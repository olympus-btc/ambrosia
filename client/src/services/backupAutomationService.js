import { buildParsedHttpError } from "@/components/pages/Store/utils/buildHttpError";
import { httpClient, parseJsonResponse } from "@/lib/http";

const BACKUP_AUTOMATION_ENDPOINT = "/backup/automation";

export async function getBackupAutomationStatus() {
  const backupAutomationStatusResponse = await httpClient(BACKUP_AUTOMATION_ENDPOINT);
  if (!backupAutomationStatusResponse.ok) {
    throw await buildParsedHttpError(backupAutomationStatusResponse, "Failed to get backup automation settings");
  }
  return parseJsonResponse(backupAutomationStatusResponse, null);
}

export async function updateBackupAutomationSettings(requestedBackupAutomationSettings) {
  const updateBackupAutomationResponse = await httpClient(BACKUP_AUTOMATION_ENDPOINT, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestedBackupAutomationSettings),
  });
  if (!updateBackupAutomationResponse.ok) {
    throw await buildParsedHttpError(updateBackupAutomationResponse, "Failed to update backup automation settings");
  }
  return parseJsonResponse(updateBackupAutomationResponse, null);
}
