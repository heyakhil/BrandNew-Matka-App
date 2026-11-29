import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  permissionLabelById,
  type AdminPermission,
  type StaffMember,
} from "../api";
import { Badge, Button, Input } from "../components/atoms";
import {
  DataTable,
  ModalDialog,
  Pager,
  Panel,
  PermissionSelector,
  paginateRows,
} from "../components/molecules";
import type { ActionProps } from "../navigation";

export function StaffPage({
  actorEmail,
  actorPermissions,
  onChanged,
  onError,
}: ActionProps & {
  actorEmail: string;
  actorPermissions: AdminPermission[];
}): ReactNode {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [page, setPage] = useState(1);
  const [permissions, setPermissions] = useState<AdminPermission[]>(() =>
    (["results", "transactions"] as AdminPermission[]).filter((perm) =>
      actorPermissions.includes(perm)
    )
  );

  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [editPermissions, setEditPermissions] = useState<AdminPermission[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setStaff(await api<StaffMember[]>("/admin/staff"));
    } catch (cause) {
      onError(cause);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    try {
      await api("/admin/staff", {
        method: "POST",
        body: JSON.stringify({ name, email, password, permissions }),
      });
      setName("");
      setEmail("");
      setPassword("");
      onChanged("Sub-admin created.");
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const toggle = async (member: StaffMember): Promise<void> => {
    try {
      await api(`/admin/staff/${member._id}`, {
        method: "PATCH",
        body: JSON.stringify({ disabled: !member.disabled }),
      });
      onChanged("Staff access updated.");
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const openEditPermissions = (member: StaffMember): void => {
    setEditingMember(member);
    setEditPermissions(member.adminPermissions ?? []);
  };

  const saveEditPermissions = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    if (!editingMember || editPermissions.length === 0) return;
    setSavingEdit(true);
    try {
      await api(`/admin/staff/${editingMember._id}`, {
        method: "PATCH",
        body: JSON.stringify({ permissions: editPermissions }),
      });
      setEditingMember(null);
      onChanged("Sub-admin permissions updated.");
      await load();
    } catch (cause) {
      onError(cause);
    } finally {
      setSavingEdit(false);
    }
  };

  const pagedStaff = paginateRows(staff, page);

  return (
    <>
      <Panel title="Create sub-admin">
        <form className="formGrid staffFormGrid" onSubmit={(event) => void submit(event)}>
          <Input
            label="Name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label="Email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label="Temporary password"
            type="password"
            minLength={12}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <PermissionSelector
            selected={permissions}
            grantablePermissions={actorPermissions}
            onChange={setPermissions}
          />
          <Button
            className="primary"
            type="submit"
            disabled={permissions.length === 0}
          >
            Create sub-admin
          </Button>
        </form>
      </Panel>

      <Panel title="Admin accounts">
        <DataTable headers={["Staff", "Permissions", "Status", "Actions"]}>
          {pagedStaff.items.map((member) => {
            const isPrimary = !member.adminPermissions;
            const isSelf = member.email?.toLowerCase() === actorEmail.toLowerCase();
            return (
              <tr key={member._id}>
                <td>
                  {member.name ?? "Primary admin"}
                  <small className="cellMeta">{member.email}</small>
                </td>
                <td>
                  {member.adminPermissions ? (
                    <div className="permissionChipList">
                      {member.adminPermissions.map((perm) => (
                        <span className="permissionChip" key={perm}>
                          {permissionLabelById[perm] ?? perm}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <Badge>Full access</Badge>
                  )}
                </td>
                <td>
                  <Badge tone={member.disabled ? "off" : "active"}>
                    {member.disabled ? "Disabled" : "Active"}
                  </Badge>
                </td>
                <td className="actions">
                  <Button
                    disabled={isPrimary || isSelf}
                    onClick={() => openEditPermissions(member)}
                  >
                    Edit permissions
                  </Button>
                  <Button
                    disabled={isPrimary || isSelf}
                    onClick={() => void toggle(member)}
                  >
                    {member.disabled ? "Enable" : "Disable"}
                  </Button>
                </td>
              </tr>
            );
          })}
        </DataTable>
        <Pager
          page={pagedStaff.safePage}
          totalPages={pagedStaff.totalPages}
          hasNext={pagedStaff.hasNext}
          onPage={setPage}
        />
      </Panel>

      {editingMember && (
        <ModalDialog
          title={`Edit Permissions: ${editingMember.name ?? editingMember.email ?? "Sub-admin"}`}
          onClose={() => setEditingMember(null)}
          closeDisabled={savingEdit}
        >
          <form
            className="stack"
            onSubmit={(event) => void saveEditPermissions(event)}
          >
            <PermissionSelector
              legend="Allowed sections & actions"
              selected={editPermissions}
              grantablePermissions={actorPermissions}
              onChange={setEditPermissions}
            />
            <div className="actions">
              <Button
                type="submit"
                className="primary"
                disabled={savingEdit || editPermissions.length === 0}
              >
                {savingEdit ? "Saving…" : "Save permissions"}
              </Button>
              <Button
                onClick={() => setEditingMember(null)}
                disabled={savingEdit}
              >
                Cancel
              </Button>
            </div>
          </form>
        </ModalDialog>
      )}
    </>
  );
}
