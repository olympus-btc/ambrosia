const secretsEncryptionCardEn = {
  secretsEncryptionCard: {
    title: "Secrets encryption",
    description: "Protect your phoenixd password, NWC connection, and push notification key with a password only you know.",
    manageButton: "Manage encryption",
    modalTitle: "Confirm wallet access",
    passwordLabel: "Wallet password",
    confirmButton: "Enter",
    cancelButton: "Cancel",
    hideButton: "Close",
    lockedBadgeLabel: "Secrets locked",
    statusLoadError: "Could not load the secrets encryption status",
    inactiveDescription: "Secrets encryption is not active. Activate it to protect your Lightning connection details.",
    walletPasswordWarning:
      "Activating encryption will use your wallet password — if you ever lose that password, there's no way to recover these secrets.",
    unlockPasswordLabel: "Unlock password",
    activateButton: "Activate encryption",
    activateSuccess: "Secrets encryption is now active",
    activateError: "Could not activate secrets encryption",
    activateAlreadyActive: "Encryption was already active — refreshing the status",
    lockedDescription: "Secrets are encrypted and currently locked. Enter the unlock password to make them available again.",
    unlockButton: "Unlock",
    unlockSuccess: "Secrets unlocked",
    unlockError: "Could not unlock secrets — check the password",
    unlockedDescription: "Secrets encryption is active and unlocked.",
    rememberOnThisDevice: "Remember on this device",
    rememberUnavailableTooltip: "Not available — no secure system keyring was found on this device.",
  },
};

export default secretsEncryptionCardEn;
