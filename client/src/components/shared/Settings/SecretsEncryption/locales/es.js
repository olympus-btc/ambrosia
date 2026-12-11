const secretsEncryptionCardEs = {
  secretsEncryptionCard: {
    title: "Cifrado de secretos",
    description: "Protege la contraseña de phoenixd, la conexión NWC y la clave de notificaciones push con una contraseña que solo tú conoces.",
    manageButton: "Administrar cifrado",
    modalTitle: "Confirmar acceso a la billetera",
    passwordLabel: "Contraseña de la billetera",
    confirmButton: "Entrar",
    cancelButton: "Cancelar",
    hideButton: "Cerrar",
    lockedBadgeLabel: "Secretos bloqueados",
    statusLoadError: "No se pudo cargar el estado del cifrado de secretos",
    inactiveDescription: "El cifrado de secretos no está activo. Actívalo para proteger los datos de tu conexión Lightning.",
    walletPasswordWarning:
      "Al activar el cifrado se va a usar tu contraseña de la billetera — si alguna vez la pierdes, no vas a poder recuperar estos secretos.",
    unlockPasswordLabel: "Contraseña de desbloqueo",
    activateButton: "Activar cifrado",
    activateSuccess: "El cifrado de secretos ya está activo",
    activateError: "No se pudo activar el cifrado de secretos",
    activateAlreadyActive: "El cifrado ya estaba activo — actualizando el estado",
    lockedDescription: "Los secretos están cifrados y actualmente bloqueados. Ingresa la contraseña de desbloqueo para volver a tener acceso a ellos.",
    unlockButton: "Desbloquear",
    unlockSuccess: "Secretos desbloqueados",
    unlockError: "No se pudo desbloquear los secretos — revisa la contraseña",
    unlockedDescription: "El cifrado de secretos está activo y desbloqueado.",
    rememberOnThisDevice: "Recordar en este dispositivo",
    rememberUnavailableTooltip: "No disponible — no se encontró un keyring seguro del sistema en este dispositivo.",
  },
};

export default secretsEncryptionCardEs;
