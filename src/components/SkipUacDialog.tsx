import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Spinner,
  Text,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import {
  getSkipUacStatus,
  installSkipUacShortcut,
  removeSkipUacShortcut,
} from "../api/firewall";
import type { SkipUacStatus } from "../types/firewall";

const useStyles = makeStyles({
  body: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    marginTop: tokens.spacingVerticalS,
  },
  statusRow: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
  },
  infoBox: {
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: tokens.borderRadiusMedium,
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalXS,
    fontSize: tokens.fontSizeBase200,
    wordBreak: "break-all",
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

interface SkipUacDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNotify: (title: string, body?: string, intent?: "success" | "error" | "info") => void;
}

export function SkipUacDialog({
  open,
  onOpenChange,
  onNotify,
}: SkipUacDialogProps) {
  const styles = useStyles();
  const [status, setStatus] = useState<SkipUacStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    getSkipUacStatus()
      .then(setStatus)
      .catch((err) => setError(String(err)))
      .finally(() => setLoading(false));
  }, [open]);

  const handleInstall = async () => {
    setWorking(true);
    setError(null);
    try {
      const next = await installSkipUacShortcut();
      setStatus(next);
      onNotify(
        "免 UAC 快捷方式已创建",
        "之后双击桌面上的「ClearWall (免UAC)」即可直接启动，不再弹窗。",
        "success"
      );
    } catch (err) {
      setError(String(err));
    } finally {
      setWorking(false);
    }
  };

  const handleRemove = async () => {
    setWorking(true);
    setError(null);
    try {
      const next = await removeSkipUacShortcut();
      setStatus(next);
      onNotify("已移除免 UAC 计划任务与快捷方式", undefined, "info");
    } catch (err) {
      setError(String(err));
    } finally {
      setWorking(false);
    }
  };

  const isConfigured = Boolean(status?.taskExists && status?.shortcutExists);

  return (
    <Dialog open={open} onOpenChange={(_, data) => !working && onOpenChange(data.open)}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>免 UAC 快捷启动</DialogTitle>
          <DialogContent>
            {loading ? (
              <div className={styles.body}>
                <Spinner size="small" label="正在检查计划任务状态..." />
              </div>
            ) : (
              <div className={styles.body}>
                <div className={styles.statusRow}>
                  <Text weight="semibold">当前状态：</Text>
                  <Badge
                    appearance="tint"
                    color={isConfigured ? "success" : "informative"}
                  >
                    {isConfigured
                      ? "已启用"
                      : status?.taskExists
                        ? "计划任务已存在（缺少桌面快捷方式）"
                        : "未配置"}
                  </Badge>
                </div>

                <Text>
                  通过 Windows 自带的「任务计划程序」注册高权限启动项，并在桌面创建{" "}
                  <strong>ClearWall (免UAC)</strong>{" "}
                  快捷方式。之后双击该快捷方式即可直接以管理员身份打开，不再弹出 UAC 确认框。
                </Text>

                {status && (
                  <div className={styles.infoBox}>
                    <Text>绑定程序：{status.currentExe}</Text>
                    <Text>桌面快捷方式：{status.shortcutPath}</Text>
                  </div>
                )}

                <Text className={styles.hint}>
                  如果以后移动了便携版 .exe 的位置，只需再点一次「更新 / 重建」即可同步路径。
                </Text>

                {error && <Text className={styles.error}>{error}</Text>}
              </div>
            )}
          </DialogContent>
          <DialogActions>
            {(status?.taskExists || status?.shortcutExists) && (
              <Button
                appearance="secondary"
                onClick={() => void handleRemove()}
                disabled={working || loading}
              >
                移除配置
              </Button>
            )}
            <Button
              appearance="secondary"
              onClick={() => onOpenChange(false)}
              disabled={working}
            >
              关闭
            </Button>
            <Button
              appearance="primary"
              onClick={() => void handleInstall()}
              disabled={working || loading}
            >
              {working
                ? "处理中..."
                : isConfigured
                  ? "更新 / 重建"
                  : "创建免 UAC 快捷方式"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
