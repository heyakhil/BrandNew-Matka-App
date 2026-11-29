import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, type Banner } from "../api";
import { Badge, Button, Input } from "../components/atoms";
import { Panel } from "../components/molecules";
import type { ActionProps } from "../navigation";

function readImageDataUrl(
  file: File,
  onSuccess: (dataUrl: string) => void | Promise<void>,
  onError: (cause: unknown) => void
): void {
  if (file.size > 1_400_000) {
    onError(new Error("Banner image must be smaller than 1.4 MB."));
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => onError(new Error("Unable to read the selected image."));
  reader.onload = () => {
    if (typeof reader.result === "string") {
      void onSuccess(reader.result);
    }
  };
  reader.readAsDataURL(file);
}

export function BannersPage({ onChanged, onError }: ActionProps): ReactNode {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [imageData, setImageData] = useState("");

  const load = useCallback(async (): Promise<void> => {
    try {
      setBanners(await api<Banner[]>("/admin/banners"));
    } catch (cause) {
      onError(cause);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const chooseImage = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (!file) return;
    readImageDataUrl(file, setImageData, onError);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    try {
      await api("/admin/banners", {
        method: "POST",
        body: JSON.stringify({
          title,
          imageData,
          linkUrl,
          active: true,
          sortOrder: banners.length,
        }),
      });
      setTitle("");
      setLinkUrl("");
      setImageData("");
      onChanged("Banner uploaded.");
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const toggle = async (banner: Banner): Promise<void> => {
    try {
      await api(`/admin/banners/${banner._id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !banner.active }),
      });
      onChanged("Banner updated.");
      await load();
    } catch (cause) {
      onError(cause);
    }
  };

  const replace = (
    banner: Banner,
    event: ChangeEvent<HTMLInputElement>
  ): void => {
    const file = event.target.files?.[0];
    if (!file) return;
    readImageDataUrl(
      file,
      async (dataUrl) => {
        try {
          await api(`/admin/banners/${banner._id}`, {
            method: "PATCH",
            body: JSON.stringify({ imageData: dataUrl }),
          });
          onChanged("Banner image replaced.");
          await load();
        } catch (cause) {
          onError(cause);
        }
      },
      onError
    );
  };

  return (
    <>
      <Panel title="Upload slider banner">
        <form className="formGrid" onSubmit={(event) => void submit(event)}>
          <Input
            label="Banner title"
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Input
            label="Link URL (optional)"
            type="url"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
          />
          <Input
            label="Image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
            onChange={chooseImage}
          />
          {imageData && (
            <img className="bannerPreview" src={imageData} alt="Banner preview" />
          )}
          <Button className="primary" type="submit" disabled={!imageData}>
            Upload banner
          </Button>
        </form>
      </Panel>
      <Panel title="Slider banners">
        <div className="bannerGrid">
          {banners.map((banner) => (
            <article className="bannerCard" key={banner._id}>
              <img src={banner.imageData} alt={banner.title} />
              <div>
                <strong>{banner.title}</strong>
                <Badge tone={banner.active ? "active" : "off"}>
                  {banner.active ? "Live" : "Hidden"}
                </Badge>
              </div>
              <label className="replaceUpload">
                Replace image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => replace(banner, event)}
                />
              </label>
              <Button onClick={() => void toggle(banner)}>
                {banner.active ? "Hide" : "Publish"}
              </Button>
            </article>
          ))}
        </div>
        {banners.length === 0 && <p>No banners uploaded.</p>}
      </Panel>
    </>
  );
}
