"use client";

import { useRef, useState } from "react";

import { addToast, Button, Input, Select, SelectItem, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { resolveRoleName } from "@/components/pages/Store/Users/Roles/utils/roleTemplates";
import { useHeroUILabels } from "@/hooks/useHeroUILabels";

export function AddUsersModal({ data, setData, roles, onChange, addUsersShowModal, setAddUsersShowModal, addUser }) {
  const userTranslations = useTranslations();
  const { selectListboxProps } = useHeroUILabels();
  const [showPin, setShowPin] = useState(false);
  const [userPinConfirmation, setUserPinConfirmation] = useState("");
  const [showCurrentUserPin, setShowCurrentUserPin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const isUserPinConfirmed = data.userPin?.length === 6 && userPinConfirmation === data.userPin;
  const hasUserPinMismatch = userPinConfirmation.length > 0 && userPinConfirmation !== data.userPin;

  const handleAddModalOpenChange = (isModalOpen) => {
    if (!isModalOpen) {
      setUserPinConfirmation("");
    }
    setAddUsersShowModal(isModalOpen);
  };

  const handleSubmitAddUser = async (event) => {
    event.preventDefault();

    if (isSubmittingRef.current || !isUserPinConfirmed) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      await addUser(data);
    } catch {
      return;
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }

    addToast({ description: userTranslations("users.toasts.createSuccess"), color: "success" });
    setData({
      userName: "",
      userPin: "",
      userPhone: "",
      userEmail: "",
      userRole: "Vendedor",
      currentUserPin: "",
    });
    handleAddModalOpenChange(false);
  };

  return (
    <Modal
      isOpen={addUsersShowModal}
      onOpenChange={handleAddModalOpenChange}
      placement="center"
      backdrop="blur"
      shouldBlockScroll={false}
      classNames={{
        backdrop: "backdrop-blur-xs bg-white/10",
        wrapper: "items-start h-auto",
        base: "my-auto overflow-hidden",
        body: "overflow-y-auto max-h-[65vh]",
      }}
    >
      <ModalContent>
        <ModalHeader>
          {userTranslations("users.modal.titleAdd")}
        </ModalHeader>
        <ModalBody>
          <form
            className="space-y-4"
            onSubmit={handleSubmitAddUser}
          >
            <Input
              label={userTranslations("users.modal.userNameLabel")}
              type="text"
              placeholder={userTranslations("users.modal.userNamePlaceholder")}
              isRequired
              errorMessage={userTranslations("users.modal.userNameError")}
              value={data.userName ?? ""}
              onChange={(event) => onChange({ ...data, userName: event.target.value })}
            />
            <Input
              label={userTranslations("users.modal.userEmailLabel")}
              type="email"
              placeholder={userTranslations("users.modal.userEmailPlaceholder")}
              value={data.userEmail ?? ""}
              onChange={(event) => onChange({ ...data, userEmail: event.target.value })}
            />
            <Input
              label={userTranslations("users.modal.userPhoneLabel")}
              type="tel"
              placeholder={userTranslations("users.modal.userPhonePlaceholder")}
              maxLength={10}
              value={data.userPhone ?? ""}
              onChange={(event) => {
                const onlyNumbers = event.target.value.replace(/\D/g, "");
                onChange({ ...data, userPhone: onlyNumbers });
              }}
            />
            <Input
              label={userTranslations("users.modal.userPinLabel")}
              type={showPin ? "text" : "password"}
              placeholder={userTranslations("users.modal.userPinPlaceholder")}
              isRequired
              minLength={6}
              maxLength={6}
              errorMessage={userTranslations("users.modal.userPinError")}
              value={data.userPin ?? ""}
              onChange={(event) => {
                const onlyNumbers = event.target.value.replace(/\D/g, "");
                onChange({ ...data, userPin: onlyNumbers });
              }}
              endContent={
                (
                  <button
                    type="button"
                    aria-label={showPin ? "Hide PIN" : "Show PIN"}
                    onClick={() => setShowPin(!showPin)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                )
              }
            />
            <Input
              label={userTranslations("users.modal.userPinConfirmLabel")}
              type="password"
              placeholder={userTranslations("users.modal.userPinConfirmPlaceholder")}
              isRequired
              minLength={6}
              maxLength={6}
              isInvalid={hasUserPinMismatch}
              errorMessage={hasUserPinMismatch ? userTranslations("users.modal.userPinMismatchError") : undefined}
              value={userPinConfirmation}
              onChange={(event) => {
                const onlyNumbers = event.target.value.replace(/\D/g, "");
                setUserPinConfirmation(onlyNumbers);
              }}
            />
            <Select
              listboxProps={selectListboxProps}
              label={userTranslations("users.modal.userRoleLabel")}
              isRequired
              defaultSelectedKeys={[data.userRole || roles?.[0]?.id || ""]}
              value={data.userRole || roles?.[0]?.id || ""}
              onChange={(event) => onChange({ ...data, userRole: event.target.value })}
            >
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {resolveRoleName(role.role, userTranslations)}
                </SelectItem>
              ))}
            </Select>
            <Input
              label={userTranslations("users.modal.authorizationPinLabel")}
              type={showCurrentUserPin ? "text" : "password"}
              placeholder={userTranslations("users.modal.authorizationPinPlaceholder")}
              isRequired
              minLength={4}
              maxLength={6}
              errorMessage={userTranslations("users.modal.authorizationPinError")}
              value={data.currentUserPin ?? ""}
              onChange={(event) => {
                const onlyNumbers = event.target.value.replace(/\D/g, "");
                onChange({ ...data, currentUserPin: onlyNumbers });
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
            <ModalFooter className="flex justify-between p-0 my-4">
              <Button
                variant="bordered"
                type="button"
                className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                onPress={() => handleAddModalOpenChange(false)}
              >
                {userTranslations("users.modal.cancelButton")}
              </Button>
              <Button
                color="primary"
                className="bg-green-800"
                type="submit"
                isDisabled={!data.userRole || !data.currentUserPin || !isUserPinConfirmed || isSubmitting}
                isLoading={isSubmitting}
              >
                {userTranslations("users.modal.submitButton")}
              </Button>
            </ModalFooter>
          </form>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
