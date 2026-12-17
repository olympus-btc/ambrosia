import fs from 'fs';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';

import { STARTUP } from '../utils/constants.js';
import { healthCheck } from '../utils/healthCheck.js';
import { logger } from '../utils/logger.js';
import { ProcessLogWriter } from '../utils/processLogFiles.js';
import { pipeProcessOutputToLogs } from '../utils/processOutputLogging.js';
import { getJavaPath, getBackendJarPath } from '../utils/resourcePaths.js';

import { phoenixdCredentialsStore } from './PhoenixdCredentialsStore.js';
import { serverSecretStore } from './ServerSecretStore.js';
import { unlockPasswordStore } from './UnlockPasswordStore.js';

const require = createRequire(import.meta.url);
const spawn = require('cross-spawn');
const treeKill = require('tree-kill');

const CONFLICTING_JAVA_ENVIRONMENT_VARIABLES = ['JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS', 'JAVA_OPTS', 'JAVA_HOME'];

function stripConflictingJavaEnvironmentVariables(environment) {
  CONFLICTING_JAVA_ENVIRONMENT_VARIABLES.forEach((environmentVariableName) => delete environment[environmentVariableName]);
}

function writeBackendSecretsTempDirectory({ webhookSecret, phoenixdPassword, serverSecret, autoUnlockPassword }) {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ambrosia-backend-'));

  const writeSecretFile = (secretFileName, secretValue) => {
    if (!secretValue) return null;
    const secretFilePath = path.join(temporaryDirectory, secretFileName);
    fs.writeFileSync(secretFilePath, secretValue, { mode: 0o600 });
    return secretFilePath;
  };

  return {
    temporaryDirectory,
    webhookSecretFilePath: writeSecretFile('webhook-secret', webhookSecret),
    phoenixdPasswordFilePath: writeSecretFile('phoenixd-password', phoenixdPassword),
    serverSecretFilePath: writeSecretFile('server-secret', serverSecret),
    autoUnlockPasswordFilePath: writeSecretFile('auto-unlock-password', autoUnlockPassword),
  };
}

function removeBackendSecretsTempDirectory(temporaryDirectory) {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}

export default class BackendService {
  constructor() {
    this.process = null;
    this.status = 'stopped';
    this.port = null;
    this.processLogWriter = null;
    this.secretsTempDirectory = null;
  }

  async start(backendPort, startupConfig) {
    if (this.process) {
      throw new Error('Backend service is already running');
    }

    this.port = backendPort;
    this.status = 'starting';

    try {
      const javaPath = getJavaPath();
      const jarPath = getBackendJarPath();

      this.processLogWriter = new ProcessLogWriter('backend');

      const commandArguments = [
        '-jar',
        jarPath,
        `--http-bind-ip=127.0.0.1`,
        `--http-bind-port=${backendPort}`,
      ];
      if (!startupConfig.phoenixdRemoteConfigured) {
        commandArguments.push(`--phoenixd-url=http://localhost:${startupConfig.phoenixdPort}`);
      }

      const backendProcessEnvironment = { ...process.env };
      stripConflictingJavaEnvironmentVariables(backendProcessEnvironment);
      backendProcessEnvironment.AMBROSIA_DEPLOYMENT = 'electron';

      const {
        temporaryDirectory: secretsTempDirectory,
        webhookSecretFilePath,
        phoenixdPasswordFilePath,
        serverSecretFilePath,
        autoUnlockPasswordFilePath,
      } = writeBackendSecretsTempDirectory({
        webhookSecret: startupConfig.webhookSecret,
        phoenixdPassword: phoenixdCredentialsStore.readHttpPassword(),
        serverSecret: serverSecretStore.read(),
        autoUnlockPassword: unlockPasswordStore.read(),
      });
      this.secretsTempDirectory = secretsTempDirectory;

      const setEnvVarIfPresent = (environmentVariableName, environmentVariableValue) => {
        if (environmentVariableValue) backendProcessEnvironment[environmentVariableName] = environmentVariableValue;
      };
      setEnvVarIfPresent('PHOENIXD_WEBHOOK_SECRET_FILE', webhookSecretFilePath);
      setEnvVarIfPresent('PHOENIXD_PASSWORD_FILE', phoenixdPasswordFilePath);
      setEnvVarIfPresent('AMBROSIA_SECRET_FILE', serverSecretFilePath);
      setEnvVarIfPresent('AUTO_UNLOCK_PASSWORD_FILE', autoUnlockPasswordFilePath);

      logger.log(`[BackendService] Starting backend at port ${backendPort}...`);

      const spawnedProcess = spawn(javaPath, commandArguments, {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: false,
        env: backendProcessEnvironment,
      });

      this.process = spawnedProcess;

      pipeProcessOutputToLogs({ spawnedProcess, processLogWriter: this.processLogWriter, consoleLabel: 'Backend' });

      spawnedProcess.on('error', (spawnError) => {
        logger.error('[BackendService] Failed to start:', spawnError);
        if (this.process === spawnedProcess) {
          this.status = 'error';
          this.cleanup();
        }
      });

      spawnedProcess.on('close', (exitCode) => {
        logger.log(`[BackendService] Process exited with code ${exitCode}`);
        if (this.process === spawnedProcess) {
          this.status = 'stopped';
          this.cleanup();
        }
      });

      logger.log('[BackendService] Waiting for backend to be healthy...');
      await healthCheck.checkBackend(backendPort);

      this.status = 'running';
      logger.log('[BackendService] Backend is running and healthy');

      return { port: backendPort };
    } catch (startupError) {
      logger.error('[BackendService] Startup failed:', startupError);
      this.status = 'error';
      await this.stop();
      throw startupError;
    } finally {
      if (this.secretsTempDirectory) {
        removeBackendSecretsTempDirectory(this.secretsTempDirectory);
        this.secretsTempDirectory = null;
      }
    }
  }

  async stop() {
    if (!this.process) {
      logger.log('[BackendService] No process to stop');
      return;
    }

    logger.log('[BackendService] Stopping backend...');

    return new Promise((resolve) => {
      const pid = this.process.pid;
      const processToKill = this.process;

      const resolveStopOnCleanExit = () => {
        clearTimeout(forceKillTimer);
        logger.log('[BackendService] Process exited cleanly');
        this.cleanup();
        resolve();
      };

      processToKill.once('exit', resolveStopOnCleanExit);

      const forceKillTimer = setTimeout(() => {
        processToKill.removeListener('exit', resolveStopOnCleanExit);
        logger.warn('[BackendService] Force killing after timeout');
        treeKill(pid, 'SIGKILL', () => {
          this.cleanup();
          resolve();
        });
      }, STARTUP.BACKEND_FORCE_KILL_TIMEOUT_MILLISECONDS);

      treeKill(pid, 'SIGTERM', (killError) => {
        if (killError) {
          logger.error('[BackendService] Failed to kill process tree:', killError);
          clearTimeout(forceKillTimer);
          processToKill.removeListener('exit', resolveStopOnCleanExit);
          treeKill(pid, 'SIGKILL', () => {
            this.cleanup();
            resolve();
          });
        }
      });
    });
  }

  cleanup() {
    if (this.process) {
      this.process.removeAllListeners();
    }
    this.process = null;
    this.status = 'stopped';
    if (this.processLogWriter) {
      this.processLogWriter.end();
      this.processLogWriter = null;
    }
  }

  getStatus() {
    return this.status;
  }

  getPort() {
    return this.port;
  }
}
