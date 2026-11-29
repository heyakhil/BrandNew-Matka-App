import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, baseUrl, uploadAppRelease, type AppReleaseItem } from "../api";
import { Badge, Button, Input, Textarea } from "../components/atoms";
import { DataTable, Pager, Panel, paginateRows } from "../components/molecules";
import type { ActionProps } from "../navigation";

function formatFileSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AppUpdatePage({ onChanged, onError }: ActionProps): ReactNode {
  const [releases, setReleases] = useState<AppReleaseItem[]>([]);
  const [versionName, setVersionName] = useState("");
  const [versionCode, setVersionCode] = useState("2");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [forceUpdate, setForceUpdate] = useState(false);
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [page, setPage] = useState(1);

  const load = useCallback(async (): Promise<void> => {
    try {
      const rows = await api<AppReleaseItem[]>("/admin/app-releases");
      setReleases(rows);
      const maxCode = rows.reduce((max, row) => Math.max(max, row.versionCode), 1);
      setVersionCode((current) => {
        const numeric = Number(current);
        return !numeric || numeric <= maxCode ? String(maxCode + 1) : current;
      });
    } catch (cause) {
      onError(cause);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const chooseApk = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setApkFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".apk")) {
      onError(new Error("Please select a valid Android .apk file."));
      event.target.value = "";
      setApkFile(null);
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      onError(new Error("APK file must be smaller than 200 MB."));
      event.target.value = "";
      setApkFile(null);
      return;
    }
    setApkFile(file);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!apkFile) {
      onError(new Error("Select an .apk file to upload."));
      return;
    }
    const code = Number(versionCode);
    if (!Number.isInteger(code) || code < 1) {
      onError(new Error("Version code must be a positive integer."));
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const created = await uploadAppRelease(
        apkFile,
        {
          versionCode: code,
          versionName: versionName.trim(),
          releaseNotes: releaseNotes.trim(),
          forceUpdate,
        },
        setUploadProgress
      );
      setVersionName("");
      setReleaseNotes("");
      setForceUpdate(false);
      setApkFile(null);
      onChanged(
        created.firebaseLive
          ? `Uploaded v${created.versionName} and sent update push notification to all users.`
          : `Uploaded v${created.versionName}. (Saved in DB; configure Firebase credentials to send live push notifications.)`
      );
      await load();
    } catch (cause) {
      onError(cause);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const toggleActive = async (release: AppReleaseItem): Promise<void> => {
    try {
      await api(`/admin/app-releases/${release._id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !release.active }),
      });
      onChanged(
        release.active
          ? "Release deactivated."
          : `v${release.versionName} set as live update.`
      );
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const removeRelease = async (release: AppReleaseItem): Promise<void> => {
    if (
      !window.confirm(
        `Delete APK release v${release.versionName} (code ${release.versionCode})?`
      )
    ) {
      return;
    }
    try {
      await api(`/admin/app-releases/${release._id}`, { method: "DELETE" });
      onChanged(`Deleted release v${release.versionName}.`);
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  return (
    <>
      <Panel title="Upload app update (APK)">
        <p>
          Uploading a new APK automatically sends a push notification to all app
          users and prompts users with an older version to download and install
          the update every time they open the app.
        </p>
        <form className="formGrid" onSubmit={(event) => void submit(event)}>
          <Input
            label="Version name (e.g. 1.1)"
            required
            maxLength={40}
            placeholder="1.1"
            value={versionName}
            onChange={(event) => setVersionName(event.target.value)}
          />
          <Input
            label="Version code (must be higher than installed)"
            type="number"
            min="1"
            required
            value={versionCode}
            onChange={(event) => setVersionCode(event.target.value)}
          />
          <Input
            label="Android APK file (.apk)"
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            required
            onChange={chooseApk}
          />
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={forceUpdate}
              onChange={(event) => setForceUpdate(event.target.checked)}
            />
            <span>Force update (hide Later button)</span>
          </label>
          <Textarea
            label="What's new / Release notes"
            maxLength={2000}
            rows={4}
            placeholder="Bug fixes and new features..."
            value={releaseNotes}
            onChange={(event) => setReleaseNotes(event.target.value)}
          />
          {apkFile && (
            <small>
              Selected: <strong>{apkFile.name}</strong> (
              {formatFileSizeMb(apkFile.size)})
            </small>
          )}
          {uploading && (
            <small>
              Uploading APK… <strong>{uploadProgress}%</strong>
            </small>
          )}
          <Button className="primary" type="submit" disabled={!apkFile || uploading}>
            {uploading ? `Uploading (${uploadProgress}%)…` : "Upload & Notify Users"}
          </Button>
        </form>
      </Panel>

      <Panel title="Uploaded releases">
        {(() => {
          const pagedReleases = paginateRows(releases, page);
          return (
            <>
              <DataTable
                headers={[
                  "Version",
                  "APK File",
                  "Notes",
                  "Mode",
                  "Status",
                  "Uploaded",
                  "Actions",
                ]}
                isEmpty={releases.length === 0}
                emptyText="No APK releases uploaded yet."
              >
                {pagedReleases.items.map((release) => (
                  <tr key={release._id}>
                    <td>
                      <strong>v{release.versionName}</strong>
                      <small className="cellMeta">Code {release.versionCode}</small>
                    </td>
                    <td>
                      {release.fileName}
                      <small className="cellMeta">
                        {formatFileSizeMb(release.fileSizeBytes)}
                      </small>
                    </td>
                    <td>{release.releaseNotes || "—"}</td>
                    <td>{release.forceUpdate ? "Forced" : "Optional"}</td>
                    <td>
                      <Badge tone={release.active ? "active" : "off"}>
                        {release.active ? "Live" : "Inactive"}
                      </Badge>
                    </td>
                    <td>{new Date(release.createdAt).toLocaleString("en-IN")}</td>
                    <td className="actions">
                      <Button onClick={() => void toggleActive(release)}>
                        {release.active ? "Deactivate" : "Set Live"}
                      </Button>
                      <a
                        className="btnLink"
                        href={`${baseUrl}/app-update/download/${release._id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Download
                      </a>
                      <Button
                        className="danger"
                        onClick={() => void removeRelease(release)}
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </DataTable>
              <Pager
                page={pagedReleases.safePage}
                totalPages={pagedReleases.totalPages}
                hasNext={pagedReleases.hasNext}
                onPage={setPage}
              />
            </>
          );
        })()}
      </Panel>
    </>
  );
}
