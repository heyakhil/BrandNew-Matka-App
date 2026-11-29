import type { ReactNode } from "react";
import { permissionGroups, type AdminPermission } from "../../api";
import { Button } from "../atoms";

export function PermissionSelector({
  selected,
  grantablePermissions,
  onChange,
  legend = "Permissions",
}: {
  selected: AdminPermission[];
  grantablePermissions: readonly AdminPermission[];
  onChange: (next: AdminPermission[]) => void;
  legend?: string;
}): ReactNode {
  const grantableSet = new Set(grantablePermissions);

  const visibleGroups = permissionGroups
    .map((group) => ({
      ...group,
      options: group.options.filter((opt) => grantableSet.has(opt.id)),
    }))
    .filter((group) => group.options.length > 0);

  const allGrantable = visibleGroups.flatMap((group) =>
    group.options.map((opt) => opt.id)
  );

  const togglePermission = (permission: AdminPermission): void => {
    onChange(
      selected.includes(permission)
        ? selected.filter((item) => item !== permission)
        : [...selected, permission]
    );
  };

  const toggleGroup = (groupIds: readonly AdminPermission[]): void => {
    const allSelected = groupIds.every((id) => selected.includes(id));
    if (allSelected) {
      onChange(selected.filter((id) => !groupIds.includes(id)));
    } else {
      onChange([...new Set([...selected, ...groupIds])]);
    }
  };

  return (
    <fieldset className="permissionSectionFieldset">
      <legend>{legend}</legend>
      <div className="permissionToolbar">
        <small className="cellMetaInline">
          Selected: <strong>{selected.length}</strong> of {allGrantable.length}
        </small>
        <div className="actions">
          <Button onClick={() => onChange(allGrantable)}>Select All</Button>
          <Button onClick={() => onChange([])}>Clear</Button>
        </div>
      </div>

      <div className="permissionGroupsGrid">
        {visibleGroups.map((group) => {
          const groupIds = group.options.map((opt) => opt.id);
          const allGroupSelected = groupIds.every((id) =>
            selected.includes(id)
          );
          return (
            <div className="permissionGroupCard" key={group.section}>
              <div className="permissionGroupHeader">
                <strong>{group.section}</strong>
                <button
                  type="button"
                  className="linkButton"
                  onClick={() => toggleGroup(groupIds)}
                >
                  {allGroupSelected ? "Clear" : "Select all"}
                </button>
              </div>
              <div className="permissionOptionList">
                {group.options.map((opt) => (
                  <label key={opt.id} className="permissionCheckboxLabel">
                    <input
                      type="checkbox"
                      checked={selected.includes(opt.id)}
                      onChange={() => togglePermission(opt.id)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
