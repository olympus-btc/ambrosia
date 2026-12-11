"use client";

import { useState } from "react";

import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Input } from "@heroui/react";
import { AlertTriangle, Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";

export function RevokeAllSessionsModal({ isOpen, setIsOpen, currentUserPin, setCurrentUserPin, isRevoking, onConfirm }) {
  const settingsTranslations = useTranslations("settings");
  const [showCurrentUserPin, setShowCurrentUserPin] = useState(false);

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      placement="center"
      backdrop="blur"
      classNames={{
        backdrop: "backdrop-blur-xs bg-white/10",
      }}
    >
      <ModalContent>
        <ModalHeader>{settingsTranslations("cardDailySessionReset.revokeSessionsModalTitle")}</ModalHeader>
        <ModalBody>
          <div className="flex items-start gap-3 border border-red-400 rounded-lg p-4">
            <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
            <p className="text-red-700 text-sm">{settingsTranslations("cardDailySessionReset.revokeSessionsWarning")}</p>
          </div>
          <Input
            label={settingsTranslations("cardDailySessionReset.currentUserPinLabel")}
            type={showCurrentUserPin ? "text" : "password"}
            placeholder={settingsTranslations("cardDailySessionReset.currentUserPinPlaceholder")}
            isRequired
            minLength={4}
            maxLength={6}
            errorMessage={settingsTranslations("cardDailySessionReset.currentUserPinError")}
            value={currentUserPin ?? ""}
            onChange={(pinChangeEvent) => {
              const onlyNumbers = pinChangeEvent.target.value.replace(/\D/g, "");
              setCurrentUserPin(onlyNumbers);
            }}
            endContent={
              (
                <button
                  type="button"
                  aria-label={showCurrentUserPin ? "Hide your PIN" : "Show your PIN"}
                  onClick={() => setShowCurrentUserPin(!showCurrentUserPin)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showCurrentUserPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              )
            }
          />
        </ModalBody>
        <ModalFooter>
          <Button
            variant="bordered"
            type="button"
            className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            onPress={() => setIsOpen(false)}
          >
            {settingsTranslations("cardDailySessionReset.revokeSessionsCancelButton")}
          </Button>
          <Button
            color="danger"
            onPress={onConfirm}
            isDisabled={isRevoking || !currentUserPin}
            isLoading={isRevoking}
          >
            {settingsTranslations("cardDailySessionReset.revokeSessionsConfirmButton")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
