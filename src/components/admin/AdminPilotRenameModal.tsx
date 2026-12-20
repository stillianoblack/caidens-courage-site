import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalScrollLock } from '../../hooks/useModalScrollLock';
import { updatePilotProgramForAdmin } from '../../lib/adminPilotProgramEdit';
import {
  PROGRAM_TYPE_OPTIONS,
  assessProgramTypeTransition,
  canonicalProgramType,
} from '../../lib/programTypeTransition';
import type { PilotProgramRecord } from '../../types/pilotProgram';

const MAX_PROGRAM_NAME_LENGTH = 80;

type AdminPilotRenameModalProps = {
  open: boolean;
  program: PilotProgramRecord | null;
  onClose: () => void;
  onSaved: () => void;
  onToast: (message: string) => void;
};

export default function AdminPilotRenameModal({
  open,
  program,
  onClose,
  onSaved,
  onToast,
}: AdminPilotRenameModalProps) {
  const [nameDraft, setNameDraft] = useState('');
  const [groupDraft, setGroupDraft] = useState('');
  const [typeDraft, setTypeDraft] = useState('');
  const [confirmPortalChange, setConfirmPortalChange] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useModalScrollLock(open);

  useEffect(() => {
    if (!open || !program) return;
    setNameDraft(program.program_name);
    setGroupDraft(program.group_name ?? '');
    setTypeDraft(canonicalProgramType(program.program_type) ?? program.program_type);
    setConfirmPortalChange(false);
    setError(null);
    setSaving(false);
  }, [open, program]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, open]);

  if (!open || !program) return null;

  const trimmedName = nameDraft.trim();
  const trimmedGroup = groupDraft.trim();
  const currentType = canonicalProgramType(program.program_type) ?? program.program_type;
  const typeChanged = typeDraft !== currentType;
  const transition = assessProgramTypeTransition(program.program_type, typeDraft);
  const displayNameChanged = trimmedName !== program.program_name.trim();
  const groupNameChanged = trimmedGroup !== (program.group_name ?? '').trim();
  const typeOptions = (PROGRAM_TYPE_OPTIONS as readonly string[]).includes(typeDraft)
    ? PROGRAM_TYPE_OPTIONS
    : [typeDraft, ...PROGRAM_TYPE_OPTIONS];
  const canSave =
    trimmedName.length > 0 &&
    trimmedName.length <= MAX_PROGRAM_NAME_LENGTH &&
    (displayNameChanged || groupNameChanged || typeChanged) &&
    (!typeChanged || transition.allowed) &&
    (!transition.confirmationRequired || confirmPortalChange) &&
    !saving;

  const handleSave = async () => {
    if (!trimmedName) {
      setError('Program name is required.');
      return;
    }
    if (trimmedName.length > MAX_PROGRAM_NAME_LENGTH) {
      setError(`Program name must be ${MAX_PROGRAM_NAME_LENGTH} characters or fewer.`);
      return;
    }

    setSaving(true);
    setError(null);

    const result = await updatePilotProgramForAdmin({
      programCode: program.program_code,
      displayName: trimmedName,
      groupName: trimmedGroup,
      programType: typeDraft,
      confirmPortalChange,
    });

    setSaving(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    onToast('Program updated.');
    onSaved();
    onClose();
  };

  return createPortal(
    <div className="adminPortal-modalBackdrop" role="presentation" onClick={onClose}>
      <div
        className="adminPortal-modal"
        role="dialog"
        aria-labelledby="admin-pilot-rename-title"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="adminPortal-modalClose"
          aria-label="Close edit program dialog"
          onClick={onClose}
        >
          ×
        </button>

        <h2 id="admin-pilot-rename-title" className="adminPortal-modalTitle">
          Edit Program
        </h2>
        <p className="adminPortal-modalDescription">
          Update the display name, group label, and program type. Access codes, student records, and billing stay the same.
        </p>

        <form
          className="adminPortal-modalForm"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSave) return;
            void handleSave();
          }}
        >
          <label className="adminPortal-modalField">
            <span className="adminPortal-modalLabel">Display Name</span>
            <input
              type="text"
              className="adminPortal-modalInput"
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              maxLength={MAX_PROGRAM_NAME_LENGTH}
              autoFocus
              required
            />
          </label>

          <label className="adminPortal-modalField">
            <span className="adminPortal-modalLabel">Group Name</span>
            <input
              type="text"
              className="adminPortal-modalInput"
              value={groupDraft}
              onChange={(event) => setGroupDraft(event.target.value)}
              maxLength={MAX_PROGRAM_NAME_LENGTH}
            />
          </label>

          <label className="adminPortal-modalField">
            <span className="adminPortal-modalLabel">Program Type</span>
            <select
              className="adminPortal-modalInput"
              value={typeDraft}
              onChange={(event) => {
                setTypeDraft(event.target.value);
                setConfirmPortalChange(false);
              }}
            >
              {typeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          {typeChanged && !transition.allowed ? (
            <p className="adminPortal-error" role="alert">
              Independent Family uses a different account system, so that type change is not available here.
            </p>
          ) : null}

          {typeChanged && transition.confirmationRequired && transition.allowed ? (
            <label className="adminPortal-modalField">
              <span className="adminPortal-modalLabel">Portal change</span>
              <span className="adminPortal-fieldHint">
                This changes the portal associated with the program. Facilitator access codes, students, and billing stay in place.
              </span>
              <input
                type="checkbox"
                checked={confirmPortalChange}
                onChange={(event) => setConfirmPortalChange(event.target.checked)}
              />{' '}
              I understand this changes the portal for this program.
            </label>
          ) : null}

          {error ? (
            <p className="adminPortal-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="adminPortal-modalActions">
            <button type="button" className="adminPortal-btn adminPortal-btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="adminPortal-btn adminPortal-btn--primary"
              disabled={!canSave}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
