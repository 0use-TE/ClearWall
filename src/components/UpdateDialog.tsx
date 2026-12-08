import { useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  ProgressBar,
  Text,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

const useStyles = makeStyles({
  body: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    marginTop: tokens.spacingVerticalS,
  },
  notes: {
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: tokens.borderRadiusMedium,
    fontSize: tokens.fontSizeBase200,
    whiteSpace: "pre-wrap",
    maxHeight: "200px",
    overflowY: "auto",
  },
  progressWrap: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
  },
  hint: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  error: {
    color: tokens.colorPaletteRedForeground1,
    fontSize: tokens.fontSizeBase200,
  },
});

interface UpdateDialogProps {
  open: boolean;
  currentVersion: string;
  update: Update | null;
  onOpenChange: (open: boolean) => void;
}

export function UpdateDialog({
  open,
  currentVersion,
  update,
  onOpenChange,
}: UpdateDialogProps) {
  const styles = useStyles();
  const [downloading, setDownloading] = useState(false);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState<number | null>(null);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleInstall = async () => {
    if (!update) return;
    setDownloading(true);
    setError(null);
    setDownloadedBytes(0);
    setTotalBytes(null);
    setStatusText("正在连接 GitHub 下载更新...");

    try {
      let received = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          setTotalBytes(event.data.contentLength ?? null);
          setStatusText("正在下载更新包...");
        } else if (event.event === "Progress") {
          received += event.data.chunkLength;
          setDownloadedBytes(received);
        } else if (event.event === "Finished") {
          setStatusText("下载完成，正在校验签名并安装...");
        }
      });
      setStatusText("安装完成，正在重启 ClearWall...");
      await relaunch();
    } catch (err) {
      setError(`更新失败: ${String(err)}`);
      setDownloading(false);
    }
  };

  const progressValue =
    totalBytes && totalBytes > 0 ? Math.min(1, downloadedBytes / totalBytes) : undefined;

  const formatMB = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

  return (
    <Dialog
      open={open && Boolean(update)}
      onOpenChange={(_, data) => !downloading && onOpenChange(data.open)}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle>发现新版本 v{update?.version}</DialogTitle>
          <DialogContent>
            {update && (
              <div className={styles.body}>
                <Text>
                  当前版本：<strong>v{currentVersion}</strong> → 最新版本：
                  <strong>v{update.version}</strong>
                </Text>

                {update.body && (
                  <div className={styles.notes}>{update.body}</div>
                )}

                {downloading && (
                  <div className={styles.progressWrap}>
                    <ProgressBar value={progressValue} />
                    <Text className={styles.hint}>
                      {statusText}
                      {totalBytes
                        ? ` (${formatMB(downloadedBytes)} / ${formatMB(totalBytes)})`
                        : downloadedBytes > 0
                          ? ` (${formatMB(downloadedBytes)})`
                          : ""}
                    </Text>
                  </div>
                )}

                {error && <Text className={styles.error}>{error}</Text>}
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <Button
              appearance="secondary"
              onClick={() => onOpenChange(false)}
              disabled={downloading}
            >
              稍后再说
            </Button>
            <Button
              appearance="primary"
              onClick={() => void handleInstall()}
              disabled={downloading}
            >
              {downloading ? "正在更新..." : "立即更新并重启"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
