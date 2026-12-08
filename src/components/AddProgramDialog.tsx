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
import { FolderOpen20Regular } from "@fluentui/react-icons";
import { pickExecutableFile } from "../api/firewall";
import type { AddProgramRuleRequest, RuleAction } from "../types/firewall";

const useStyles = makeStyles({
  form: {
    display: "flex",
    flexDirection: "column",
    gap: tokens.spacingVerticalM,
    marginTop: tokens.spacingVerticalS,
  },
  pathRow: {
    display: "flex",
    gap: tokens.spacingHorizontalS,
    alignItems: "center",
  },
  pathInput: {
    flex: 1,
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

interface AddProgramDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (req: AddProgramRuleRequest) => Promise<void>;
}

export function AddProgramDialog({
  open,
  onOpenChange,
  onSubmit,
}: AddProgramDialogProps) {
  const styles = useStyles();
  const [programPath, setProgramPath] = useState("");
  const [action, setAction] = useState<RuleAction>("allow");
  const [direction, setDirection] = useState<"in" | "out" | "both">("in");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setProgramPath("");
    setAction("allow");
    setDirection("in");
    setName("");
    setError(null);
  };

  const handleActionChange = (nextAction: RuleAction) => {
    setAction(nextAction);
    // Smart default: allow -> inbound; block -> both (outbound + inbound)
    setDirection(nextAction === "block" ? "both" : "in");
  };

  const handleBrowse = async () => {
    try {
      const picked = await pickExecutableFile();
      if (picked) {
        setProgramPath(picked);
        setError(null);
      }
    } catch (err) {
      setError(`打开文件选择框失败: ${String(err)}`);
    }
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onOpenChange(false);
  };

  const handleConfirm = async () => {
    if (!programPath.trim()) {
      setError("请先选择一个 .exe 可执行文件");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        programPath: programPath.trim(),
        action,
        direction,
        name: name.trim() || undefined,
      });
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const fileName = programPath.split(/[\\/]/).pop() || "";

  return (
    <Dialog open={open} onOpenChange={(_, data) => !submitting && onOpenChange(data.open)}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>添加程序 (.exe) 规则</DialogTitle>
          <DialogContent>
            <div className={styles.form}>
              <Field label="目标程序 (.exe)" required>
                <div className={styles.pathRow}>
                  <Input
                    className={styles.pathInput}
                    value={programPath}
                    onChange={(_, data) => setProgramPath(data.value)}
                    placeholder="点击右侧按钮选择 .exe 文件"
                  />
                  <Button
                    icon={<FolderOpen20Regular />}
                    onClick={() => void handleBrowse()}
                  >
                    选择文件
                  </Button>
                </div>
              </Field>

              <Field label="规则动作">
                <RadioGroup
                  layout="horizontal"
                  value={action}
                  onChange={(_, data) => handleActionChange(data.value as RuleAction)}
                >
                  <Radio value="allow" label="放行（允许连接）" />
                  <Radio value="block" label="阻止（禁止联网）" />
                </RadioGroup>
              </Field>

              <Field label="作用方向">
                <RadioGroup
                  layout="horizontal"
                  value={direction}
                  onChange={(_, data) =>
                    setDirection(data.value as "in" | "out" | "both")
                  }
                >
                  <Radio value="in" label="仅入站" />
                  <Radio value="out" label="仅出站" />
                  <Radio value="both" label="入站 + 出站" />
                </RadioGroup>
              </Field>

              <Field label="规则名称（可选）">
                <Input
                  value={name}
                  onChange={(_, data) => setName(data.value)}
                  placeholder={
                    fileName
                      ? `默认：ClearWall - ${action === "block" ? "阻止" : "放行"} ${fileName}`
                      : "留空将自动生成名称"
                  }
                />
              </Field>

              <Text className={styles.hint}>
                {action === "allow"
                  ? "放行程序通常只需「仅入站」即可（Windows 默认已允许所有出站）。"
                  : "阻止程序联网建议使用「入站 + 出站」，以彻底切断该程序的网络访问。"}
              </Text>

              {error && <Text className={styles.error}>{error}</Text>}
            </div>
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={handleClose} disabled={submitting}>
              取消
            </Button>
            <Button appearance="primary" onClick={handleConfirm} disabled={submitting}>
              {submitting ? "正在写入..." : "创建规则"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
