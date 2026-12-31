import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { FiImage as ImagePlus, FiVideo as VideoIcon, FiMic as Mic, FiX as X } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { uploadMedia, MAX_UPLOAD_BYTES, type UploadResult } from "@/lib/upload";
import { useTranslation } from "@/lib/i18n";

type Props = {
  value: UploadResult | null;
  onChange: (value: UploadResult | null) => void;
  disabled?: boolean;
  testIdPrefix?: string;
};

export function MediaUploadButton({
  value,
  onChange,
  disabled,
  testIdPrefix = "media",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useTranslation();

  const handlePick = () => inputRef.current?.click();

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(t("upload.tooBig"));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await uploadMedia(file);
      onChange(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (value) {
    return (
      <div className="space-y-2" data-testid={`${testIdPrefix}-preview-wrapper`}>
        <div className="relative inline-block max-w-full">
          {value.kind === "image" ? (
            <img
              src={value.url}
              alt="upload preview"
              className="max-h-64 rounded-md border border-card-border object-cover"
              data-testid={`${testIdPrefix}-preview-image`}
            />
          ) : value.kind === "video" ? (
            <video
              src={value.url}
              controls
              className="max-h-64 rounded-md border border-card-border"
              data-testid={`${testIdPrefix}-preview-video`}
            />
          ) : (
            <audio
              src={value.url}
              controls
              className="w-64"
              data-testid={`${testIdPrefix}-preview-audio`}
            />
          )}
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-1 right-1 bg-background/90 border border-border rounded-full p-1 hover:bg-destructive hover:text-destructive-foreground"
            data-testid={`${testIdPrefix}-remove`}
            aria-label={t("upload.remove")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*,audio/*"
        className="hidden"
        onChange={handleChange}
        data-testid={`${testIdPrefix}-input`}
      />
      <div className="flex items-center gap-2 flex-wrap">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1"
          onClick={handlePick}
          disabled={disabled || busy}
          data-testid={`${testIdPrefix}-pick`}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ImagePlus className="h-4 w-4" />
          )}
          <span>{busy ? t("upload.uploading") : t("upload.image")}</span>
        </Button>
        <span className="text-muted-foreground text-xs flex items-center gap-1">
          <VideoIcon className="h-3 w-3" /> {t("upload.videoOk")}
        </span>
        <span className="text-muted-foreground text-xs flex items-center gap-1">
          <Mic className="h-3 w-3" /> {t("upload.audioOk")}
        </span>
      </div>
      {error && (
        <p className="text-xs text-destructive" data-testid={`${testIdPrefix}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
