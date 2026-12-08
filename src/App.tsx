import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Badge,
  Button,
  Dropdown,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  Option,
  SearchBox,
  Spinner,
  Switch,
  Tab,
  TabList,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  Toast,
  ToastBody,
  ToastTitle,
  Toaster,
  Tooltip,
  makeStyles,
  tokens,
  useId,
  useToastController,
} from "@fluentui/react-components";
import {
  Add20Regular,
  AppGeneric20Regular,
  ArrowClockwise20Regular,
  ArrowDownload20Regular,
  Delete20Regular,
  Flash20Regular,
  WeatherMoon20Regular,
  WeatherSunny20Regular,
} from "@fluentui/react-icons";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import logoImg from "./assets/logo.png";
import {
  addPortFirewallRule,
  addProgramFirewallRule,
  checkIsAdmin,
  deleteFirewallRule,
  listFirewallRules,
  setFirewallRuleEnabled,
} from "./api/firewall";
import { AddPortDialog } from "./components/AddPortDialog";
import { AddProgramDialog } from "./components/AddProgramDialog";
import { DeleteConfirmDialog } from "./components/DeleteConfirmDialog";
import { SkipUacDialog } from "./components/SkipUacDialog";
import { UpdateDialog } from "./components/UpdateDialog";
import type {
  AddPortRuleRequest,
  AddProgramRuleRequest,
  FirewallRule,
} from "./types/firewall";

const useStyles = makeStyles({
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    backgroundColor: tokens.colorNeutralBackground2,
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    gap: tokens.spacingHorizontalM,
    flexShrink: 0,
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
  },
  brandLogo: {
    width: "26px",
    height: "26px",
    objectFit: "contain",
    display: "block",
  },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
  },
  banner: {
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL} 0`,
    flexShrink: 0,
  },
  toolbar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    flexShrink: 0,
  },
  filters: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: tokens.spacingHorizontalS,
    flex: 1,
    justifyContent: "flex-end",
  },
  searchBox: {
    minWidth: "260px",
    maxWidth: "380px",
    flex: "1 1 260px",
  },
  filterDropdown: {
    minWidth: "118px",
  },
  tableWrap: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`,
  },
  tableCard: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    overflowX: "hidden",
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: tokens.borderRadiusLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  table: {
    width: "100%",
    tableLayout: "fixed",
  },
  stickyTh: {
    position: "sticky",
    top: 0,
    zIndex: 2,
    backgroundColor: tokens.colorNeutralBackground2,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  ruleNameCell: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    paddingTop: "6px",
    paddingBottom: "6px",
    minWidth: 0,
  },
  ruleTitle: {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  ruleSub: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  mono: {
    fontFamily: "Consolas, 'Cascadia Mono', monospace",
    fontSize: tokens.fontSizeBase200,
    display: "block",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  exeText: {
    display: "block",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
  },
  centerBox: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: tokens.spacingVerticalM,
    padding: "64px 16px",
    color: tokens.colorNeutralForeground3,
  },
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
    flexShrink: 0,
  },
});

interface AppProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

type DirectionTab = "in" | "out" | "all";
type StatusFilter = "all" | "enabled" | "disabled";
type ActionFilter = "all" | "allow" | "block";
type SourceFilter = "all" | "clearwall";

function shortExeName(fullPath: string): string {
  if (!fullPath) return "—";
  const parts = fullPath.split(/[\\/]/);
  return parts[parts.length - 1] || fullPath;
}

export default function App({ isDark, onToggleTheme }: AppProps) {
  const styles = useStyles();
  const toasterId = useId("toaster");
  const { dispatchToast } = useToastController(toasterId);
  const searchRef = useRef<HTMLInputElement>(null);

  const [isAdmin, setIsAdmin] = useState<boolean>(true);
  const [rules, setRules] = useState<FirewallRule[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyRuleId, setBusyRuleId] = useState<string | null>(null);

  // Filters
  const [directionTab, setDirectionTab] = useState<DirectionTab>("in");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");

  // Dialogs
  const [portDialogOpen, setPortDialogOpen] = useState(false);
  const [programDialogOpen, setProgramDialogOpen] = useState(false);
  const [skipUacOpen, setSkipUacOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FirewallRule | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Updater
  const [appVersion, setAppVersion] = useState<string>("0.1.2");
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const notify = useCallback(
    (title: string, body?: string, intent: "success" | "error" | "info" = "success") => {
      dispatchToast(
        <Toast>
          <ToastTitle>{title}</ToastTitle>
          {body && <ToastBody>{body}</ToastBody>}
        </Toast>,
        { intent, timeout: 3000 }
      );
    },
    [dispatchToast]
  );

  const fetchRules = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const list = await listFirewallRules();
      setRules(list);
    } catch (err) {
      setLoadError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const checkForUpdate = useCallback(
    async (silent = false) => {
      if (checkingUpdate) return;
      setCheckingUpdate(true);
      try {
        const update = await check();
        if (update) {
          setAvailableUpdate(update);
          if (!silent) {
            setUpdateDialogOpen(true);
          } else {
            notify(
              `发现新版本 v${update.version}`,
              "点击右下角版本号即可一键更新",
              "info"
            );
          }
        } else if (!silent) {
          notify("当前已是最新版本", `ClearWall v${appVersion}`, "info");
        }
      } catch (err) {
        if (!silent) {
          notify("检查更新失败", String(err), "error");
        }
      } finally {
        setCheckingUpdate(false);
      }
    },
    [appVersion, checkingUpdate, notify]
  );

  useEffect(() => {
    void getVersion().then(setAppVersion).catch(() => {});
    void checkIsAdmin().then(setIsAdmin).catch(() => setIsAdmin(false));
    void fetchRules();
    const timer = window.setTimeout(() => {
      void checkForUpdate(true);
    }, 2000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ctrl+F / Ctrl+K to focus search box
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const counts = useMemo(() => {
    let inbound = 0;
    let outbound = 0;
    for (const r of rules) {
      if (r.direction === "in") inbound++;
      else outbound++;
    }
    return { inbound, outbound, all: rules.length };
  }, [rules]);

  const filteredRules = useMemo(() => {
    const tokensList = deferredSearch
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return rules.filter((r) => {
      if (directionTab !== "all" && r.direction !== directionTab) return false;
      if (statusFilter === "enabled" && !r.enabled) return false;
      if (statusFilter === "disabled" && r.enabled) return false;
      if (actionFilter !== "all" && r.action !== actionFilter) return false;
      if (sourceFilter === "clearwall" && r.grouping !== "ClearWall") return false;

      if (tokensList.length > 0) {
        const haystack = [
          r.name,
          r.applicationName,
          r.localPorts,
          r.protocolLabel,
          r.grouping,
          r.description,
        ]
          .join(" ")
          .toLowerCase();
        for (const t of tokensList) {
          if (!haystack.includes(t)) return false;
        }
      }
      return true;
    });
  }, [rules, directionTab, statusFilter, actionFilter, sourceFilter, deferredSearch]);

  const handleToggleEnabled = async (rule: FirewallRule, nextEnabled: boolean) => {
    setBusyRuleId(rule.id);
    // Optimistic update
    setRules((prev) =>
      prev.map((item) =>
        item.id === rule.id ? { ...item, enabled: nextEnabled } : item
      )
    );
    try {
      await setFirewallRuleEnabled(rule, nextEnabled);
      notify(nextEnabled ? "已启用规则" : "已禁用规则", rule.name, "info");
    } catch (err) {
      // Revert on failure
      setRules((prev) =>
        prev.map((item) =>
          item.id === rule.id ? { ...item, enabled: rule.enabled } : item
        )
      );
      notify("修改失败", String(err), "error");
    } finally {
      setBusyRuleId(null);
    }
  };

  const handleDeleteConfirm = async (rule: FirewallRule) => {
    setDeleting(true);
    try {
      await deleteFirewallRule(rule);
      setRules((prev) => prev.filter((item) => item.id !== rule.id));
      setDeleteTarget(null);
      notify("已删除规则", rule.name, "success");
    } catch (err) {
      notify("删除失败", String(err), "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleAddPort = async (req: AddPortRuleRequest) => {
    const created = await addPortFirewallRule(req);
    await fetchRules(true);
    notify(
      "端口规则已创建",
      `已开放端口 ${req.port}（共创建 ${created.length} 条入站规则）`,
      "success"
    );
  };

  const handleAddProgram = async (req: AddProgramRuleRequest) => {
    const created = await addProgramFirewallRule(req);
    await fetchRules(true);
    const exe = shortExeName(req.programPath);
    notify(
      req.action === "block" ? "程序阻止规则已创建" : "程序放行规则已创建",
      `${exe}（共创建 ${created.length} 条规则）`,
      "success"
    );
  };

  return (
    <div className={styles.root}>
      <Toaster toasterId={toasterId} position="bottom-end" />

      {/* Header */}
      <header className={styles.header}>
        <div className={styles.brand}>
          <img src={logoImg} alt="ClearWall" className={styles.brandLogo} />
          <Text size={500} weight="semibold">
            ClearWall
          </Text>
        </div>

        <div className={styles.actions}>
          <Button
            appearance="primary"
            icon={<Add20Regular />}
            onClick={() => setPortDialogOpen(true)}
          >
            开放端口
          </Button>
          <Button
            appearance="secondary"
            icon={<AppGeneric20Regular />}
            onClick={() => setProgramDialogOpen(true)}
          >
            程序规则 (.exe)
          </Button>
          <Tooltip content="免 UAC 快捷启动设置" relationship="label">
            <Button
              appearance="subtle"
              icon={<Flash20Regular />}
              onClick={() => setSkipUacOpen(true)}
            >
              免 UAC
            </Button>
          </Tooltip>
          <Tooltip content="刷新防火墙规则" relationship="label">
            <Button
              appearance="subtle"
              icon={<ArrowClockwise20Regular />}
              onClick={() => void fetchRules()}
              disabled={loading}
            />
          </Tooltip>
          <Tooltip content={isDark ? "切换浅色模式" : "切换深色模式"} relationship="label">
            <Button
              appearance="subtle"
              icon={isDark ? <WeatherSunny20Regular /> : <WeatherMoon20Regular />}
              onClick={onToggleTheme}
            />
          </Tooltip>
        </div>
      </header>

      {/* Non-admin warning banner */}
      {!isAdmin && (
        <div className={styles.banner}>
          <MessageBar intent="warning">
            <MessageBarBody>
              <MessageBarTitle>当前为非管理员权限</MessageBarTitle>
              你可以正常搜索和浏览所有规则，但新增、开关或删除规则需要以管理员身份运行 ClearWall。
            </MessageBarBody>
          </MessageBar>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className={styles.toolbar}>
        <TabList
          selectedValue={directionTab}
          onTabSelect={(_, data) => setDirectionTab(data.value as DirectionTab)}
          size="small"
        >
          <Tab value="in">入站规则 ({counts.inbound})</Tab>
          <Tab value="out">出站规则 ({counts.outbound})</Tab>
          <Tab value="all">全部 ({counts.all})</Tab>
        </TabList>

        <div className={styles.filters}>
          <SearchBox
            ref={searchRef}
            className={styles.searchBox}
            placeholder="搜索规则名、端口、.exe 路径... (Ctrl+F)"
            value={searchQuery}
            onChange={(_, data) => setSearchQuery(data.value)}
            size="medium"
          />

          <Dropdown
            className={styles.filterDropdown}
            aria-label="状态筛选"
            value={
              statusFilter === "all"
                ? "全部状态"
                : statusFilter === "enabled"
                  ? "仅已启用"
                  : "仅已禁用"
            }
            selectedOptions={[statusFilter]}
            onOptionSelect={(_, data) =>
              setStatusFilter((data.optionValue as StatusFilter) || "all")
            }
          >
            <Option value="all">全部状态</Option>
            <Option value="enabled">仅已启用</Option>
            <Option value="disabled">仅已禁用</Option>
          </Dropdown>

          <Dropdown
            className={styles.filterDropdown}
            aria-label="动作筛选"
            value={
              actionFilter === "all"
                ? "全部动作"
                : actionFilter === "allow"
                  ? "允许"
                  : "阻止"
            }
            selectedOptions={[actionFilter]}
            onOptionSelect={(_, data) =>
              setActionFilter((data.optionValue as ActionFilter) || "all")
            }
          >
            <Option value="all">全部动作</Option>
            <Option value="allow">允许</Option>
            <Option value="block">阻止</Option>
          </Dropdown>

          <Dropdown
            className={styles.filterDropdown}
            aria-label="来源筛选"
            value={sourceFilter === "all" ? "全部来源" : "ClearWall 创建"}
            selectedOptions={[sourceFilter]}
            onOptionSelect={(_, data) =>
              setSourceFilter((data.optionValue as SourceFilter) || "all")
            }
          >
            <Option value="all">全部来源</Option>
            <Option value="clearwall">ClearWall 创建</Option>
          </Dropdown>
        </div>
      </div>

      {/* Main Rule Table */}
      <main className={styles.tableWrap}>
        {loading ? (
          <div className={styles.centerBox}>
            <Spinner label="正在读取 Windows 防火墙规则..." />
          </div>
        ) : loadError ? (
          <div className={styles.centerBox}>
            <Text weight="semibold">读取规则失败</Text>
            <Text>{loadError}</Text>
            <Button appearance="primary" onClick={() => void fetchRules()}>
              重试
            </Button>
          </div>
        ) : filteredRules.length === 0 ? (
          <div className={styles.centerBox}>
            <Text size={400} weight="semibold">
              没有找到匹配的规则
            </Text>
            <Text size={200}>尝试调整搜索关键词或清空筛选条件</Text>
            {(searchQuery ||
              statusFilter !== "all" ||
              actionFilter !== "all" ||
              sourceFilter !== "all") && (
              <Button
                appearance="secondary"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                  setActionFilter("all");
                  setSourceFilter("all");
                }}
              >
                重置筛选
              </Button>
            )}
          </div>
        ) : (
          <div className={styles.tableCard}>
            <Table
              className={styles.table}
              size="small"
              aria-label="Windows 防火墙规则列表"
            >
              <TableHeader>
                <TableRow>
                  <TableHeaderCell className={styles.stickyTh} style={{ width: "66px" }}>
                    启用
                  </TableHeaderCell>
                  <TableHeaderCell className={styles.stickyTh}>规则名称</TableHeaderCell>
                  <TableHeaderCell className={styles.stickyTh} style={{ width: "74px" }}>
                    动作
                  </TableHeaderCell>
                  <TableHeaderCell className={styles.stickyTh} style={{ width: "136px" }}>
                    协议 / 端口
                  </TableHeaderCell>
                  <TableHeaderCell className={styles.stickyTh} style={{ width: "176px" }}>
                    程序 (.exe)
                  </TableHeaderCell>
                  {directionTab === "all" && (
                    <TableHeaderCell className={styles.stickyTh} style={{ width: "66px" }}>
                      方向
                    </TableHeaderCell>
                  )}
                  <TableHeaderCell
                    className={styles.stickyTh}
                    style={{ width: "56px", textAlign: "right" }}
                  >
                    操作
                  </TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRules.map((rule) => {
                  const cleanPorts = rule.localPorts
                    ? rule.localPorts.replace(/,+$/, "")
                    : "";
                  const protoPort =
                    cleanPorts && cleanPorts !== "*"
                      ? `${rule.protocolLabel} : ${cleanPorts}`
                      : rule.protocolLabel;

                  return (
                    <TableRow key={rule.id} className="cw-rule-row">
                      <TableCell>
                        <Switch
                          checked={rule.enabled}
                          disabled={busyRuleId === rule.id}
                          onChange={(_, data) =>
                            void handleToggleEnabled(rule, data.checked)
                          }
                          aria-label={`切换 ${rule.name}`}
                        />
                      </TableCell>
                      <TableCell>
                        <div className={styles.ruleNameCell}>
                          <Tooltip content={rule.name} relationship="label">
                            <Text weight="medium" size={300} className={styles.ruleTitle}>
                              {rule.name}
                            </Text>
                          </Tooltip>
                          {(rule.grouping || rule.description) && (
                            <Tooltip
                              content={rule.description || rule.grouping}
                              relationship="description"
                            >
                              <span className={styles.ruleSub}>
                                {rule.grouping ? `[${rule.grouping}] ` : ""}
                                {rule.description}
                              </span>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          appearance="tint"
                          color={rule.action === "allow" ? "success" : "danger"}
                        >
                          {rule.action === "allow" ? "允许" : "阻止"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Tooltip content={protoPort} relationship="label">
                          <span className={styles.mono}>{protoPort}</span>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        {rule.applicationName ? (
                          <Tooltip content={rule.applicationName} relationship="label">
                            <span className={styles.exeText}>
                              {shortExeName(rule.applicationName)}
                            </span>
                          </Tooltip>
                        ) : (
                          <Text size={200} style={{ color: tokens.colorNeutralForeground4 }}>
                            所有程序
                          </Text>
                        )}
                      </TableCell>
                      {directionTab === "all" && (
                        <TableCell>
                          <Badge
                            appearance="tint"
                            color={rule.direction === "in" ? "informative" : "brand"}
                          >
                            {rule.direction === "in" ? "入站" : "出站"}
                          </Badge>
                        </TableCell>
                      )}
                      <TableCell style={{ textAlign: "right" }}>
                        <Tooltip content="删除规则" relationship="label">
                          <Button
                            appearance="subtle"
                            size="small"
                            icon={<Delete20Regular />}
                            onClick={() => setDeleteTarget(rule)}
                            aria-label={`删除 ${rule.name}`}
                          />
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className={styles.footer}>
        <Text size={200} style={{ color: tokens.colorNeutralForeground3 }}>
          当前显示 {filteredRules.length} 条规则
        </Text>

        {availableUpdate ? (
          <Button
            size="small"
            appearance="subtle"
            icon={<ArrowDownload20Regular />}
            onClick={() => setUpdateDialogOpen(true)}
          >
            发现新版本 v{availableUpdate.version}
          </Button>
        ) : (
          <Button
            size="small"
            appearance="subtle"
            disabled={checkingUpdate}
            onClick={() => void checkForUpdate(false)}
          >
            {checkingUpdate ? "正在检查更新..." : `v${appVersion} · 检查更新`}
          </Button>
        )}
      </footer>

      {/* Dialogs */}
      <AddPortDialog
        open={portDialogOpen}
        onOpenChange={setPortDialogOpen}
        onSubmit={handleAddPort}
      />
      <AddProgramDialog
        open={programDialogOpen}
        onOpenChange={setProgramDialogOpen}
        onSubmit={handleAddProgram}
      />
      <DeleteConfirmDialog
        rule={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
      <SkipUacDialog
        open={skipUacOpen}
        onOpenChange={setSkipUacOpen}
        onNotify={notify}
      />
      <UpdateDialog
        open={updateDialogOpen}
        currentVersion={appVersion}
        update={availableUpdate}
        onOpenChange={setUpdateDialogOpen}
      />
    </div>
  );
}
