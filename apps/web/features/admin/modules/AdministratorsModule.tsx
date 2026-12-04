"use client";

import { useTable, useUpdate } from "@refinedev/core";
import { RefreshCw, ShieldCheck, Terminal } from "lucide-react";
import { useState } from "react";
import type { AdminRole, AdminStatus } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Card } from "@psyduck/ui/components/card";
import { Select } from "@psyduck/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@psyduck/ui/components/table";
import { formatAdminError } from "../lib/admin-api";
import type { AdminMemberItem } from "../types";
import { useAdminSession } from "../components";
import { formatDateTime, OwnerOnlyGate, PageHeader } from "../components";

function AdministratorsContent() {
  const { session, notify } = useAdminSession();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const { result, tableQuery } = useTable<AdminMemberItem>({
    resource: "administrators",
    pagination: { mode: "off" },
    syncWithLocation: false,
  });

  const { mutateAsync: updateMember } = useUpdate<AdminMemberItem>();

  async function handleUpdate(
    member: AdminMemberItem,
    patch: { role?: AdminRole; status?: AdminStatus },
  ) {
    if (
      patch.status === "disabled" &&
      !window.confirm(`确定停用管理员 ${member.email} 吗？停用将立即吊销该账号的全部登录会话。`)
    ) {
      return;
    }
    setActionError(null);
    setBusyUserId(member.userId);
    try {
      await updateMember({
        resource: "administrators",
        id: member.userId,
        values: patch,
      });
      notify({
        tone: "success",
        title: "管理员权限已更新",
        description: patch.status === "disabled" ? "该账号的在线会话已同步吊销。" : undefined,
      });
      await tableQuery.refetch();
    } catch (err) {
      setActionError(formatAdminError(err));
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="管理员账号管理"
        description="管理已预置的后台成员角色与启停状态。系统强制保留至少一名活跃所有者（Owner），停用成员将同步吊销全部 Better Auth 会话。"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void tableQuery.refetch()}
            disabled={tableQuery.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${tableQuery.isFetching ? "animate-spin" : ""}`} />
            <span>刷新</span>
          </Button>
        }
      />

      <Alert className="flex items-start gap-3">
        <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="space-y-1 text-xs">
          <p className="font-semibold text-foreground">
            新增管理员使用部署侧受控命令（不开放公网注册）
          </p>
          <p className="font-mono text-muted-foreground">
            ADMIN_EMAIL=editor@example.com ADMIN_NAME=&quot;Editor&quot; ADMIN_ROLE=editor pnpm
            --filter @psyduck/api provision-admin
          </p>
        </div>
      </Alert>

      {actionError ? <Alert variant="destructive">{actionError}</Alert> : null}
      {tableQuery.error ? (
        <Alert variant="destructive">{formatAdminError(tableQuery.error)}</Alert>
      ) : null}

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>成员信息</TableHead>
              <TableHead>角色（RBAC）</TableHead>
              <TableHead>账号状态</TableHead>
              <TableHead>创建时间</TableHead>
              <TableHead>更新时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tableQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : result.data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  暂无管理员记录。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((member) => {
                const isSelf = member.userId === session.user.id;
                const busy = busyUserId === member.userId;
                return (
                  <TableRow key={member.userId}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-primary" />
                        <div>
                          <p className="font-medium text-foreground">
                            {member.name}
                            {isSelf ? (
                              <Badge variant="outline" className="ml-2">
                                当前登录
                              </Badge>
                            ) : null}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">{member.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Select
                        aria-label={`角色 ${member.email}`}
                        value={member.role}
                        disabled={busy}
                        onChange={(event) =>
                          void handleUpdate(member, { role: event.target.value as AdminRole })
                        }
                        className="min-h-9 w-36 py-1 text-xs"
                      >
                        <option value="owner">所有者（owner）</option>
                        <option value="editor">编辑者（editor）</option>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Badge variant={member.status === "active" ? "success" : "destructive"}>
                        {member.status === "active" ? "活跃" : "已停用"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(member.createdAt)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(member.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {member.status === "active" ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleUpdate(member, { status: "disabled" })}
                        >
                          停用账号
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleUpdate(member, { status: "active" })}
                        >
                          恢复启用
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function AdministratorsModule() {
  return (
    <OwnerOnlyGate featureName="管理员账号管理">
      <AdministratorsContent />
    </OwnerOnlyGate>
  );
}
