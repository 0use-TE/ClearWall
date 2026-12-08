import { useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  Radio,
  RadioGroup,
  Text,
  makeStyles,
  tokens,
} from "@fluentui/react-components";
import type { AddPortRuleRequest } from "../types/firewall";

const useStyles = makeStyles({
  form: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    marginTop: tokens.spacingVerticalS,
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

interface AddPortDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (req: AddPortRuleRequest) => Promise<void>;
}

export function AddPortDialog({
  open,
  onOpenChange,
  onSubmit,
}: AddPortDialogProps) {
  const styles = useStyles();
  const [port, setPort] = useState("");
  const [protocol, setProtocol] = useState<"both" | "tcp" | "udp">("both");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setPort("");
    setProtocol("both");
    setName("");
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onOpenChange(false);
  };

  const handleConfirm = async () => {
    if (!port.trim()) {
      setError("请输入要开放的端口号，例如 8080 或 8000-8010");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        port: port.trim(),
        protocol,
        name: name.trim() || undefined,
        action: "allow",
        direction: "in",
      });
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(_, data) => !submitting && onOpenChange(data.open)}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>开放端口</DialogTitle>
          <DialogContent>
            <div className={styles.form}>
              <Field
                label="端口号"
                required
                hint="支持单个端口（8080）、端口范围（8000-8010）或逗号分隔（80, 443）"
              >
                <Input
                  value={port}
                  onChange={(_, data) => setPort(data.value)}
                  placeholder="例如：8080"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void handleConfirm();
                    }
                  }}
                />
              </Field>

              <Field label="协议">
                <RadioGroup
                  layout="horizontal"
                  value={protocol}
                  onChange={(_, data) =>
                    setProtocol(data.value as "both" | "tcp" | "udp")
                  }
                >
                  <Radio value="both" label="TCP + UDP（推荐）" />
                  <Radio value="tcp" label="仅 TCP" />
                  <Radio value="udp" label="仅 UDP" />
                </RadioGroup>
              </Field>

              <Field label="规则名称（可选）">
                <Input
                  value={name}
                  onChange={(_, data) => setName(data.value)}
                  placeholder={
                    port.trim()
                      ? `默认：ClearWall - 开放端口 ${port.trim()}`
                      : "留空将自动生成名称"
                  }
                />
              </Field>

              <Text className={styles.hint}>
                默认创建「入站允许」规则并立即启用（Windows 出站默认已全部放行）。
              </Text>

              {error && <Text className={styles.error}>{error}</Text>}
            </div>
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={handleClose} disabled={submitting}>
              取消
            </Button>
            <Button appearance="primary" onClick={handleConfirm} disabled={submitting}>
              {submitting ? "正在写入..." : "开放端口"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
