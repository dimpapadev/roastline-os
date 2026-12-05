import crypto from 'node:crypto';
import { getDb, toPlainArray } from '../db/connection.js';
import type { DepartmentMessage, StaffRole } from '@roastline/shared';

export function listMessages(limit = 80): DepartmentMessage[] {
  const db = getDb();
  const rows = toPlainArray<Record<string, unknown>>(
    db.prepare('SELECT * FROM department_messages ORDER BY created_at DESC LIMIT ?').all(limit)
  );
  return rows
    .reverse()
    .map((r) => ({
      id: String(r.id),
      senderId: String(r.sender_id),
      senderName: String(r.sender_name),
      senderRole: r.sender_role as StaffRole,
      senderDeptId: r.sender_dept_id ? String(r.sender_dept_id) : null,
      targetChannel: String(r.target_channel),
      body: String(r.body),
      priority: (r.priority as 'normal' | 'urgent') ?? 'normal',
      createdAt: String(r.created_at),
    }));
}

export function createMessage(input: {
  senderId: string;
  senderName: string;
  senderRole: StaffRole;
  senderDeptId?: string | null;
  targetChannel: string;
  body: string;
  priority?: 'normal' | 'urgent';
}): DepartmentMessage {
  const db = getDb();
  const id = `msg-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const body = input.body.trim();
  if (!body) throw new Error('Message cannot be empty');

  db.prepare(`
    INSERT INTO department_messages
      (id, sender_id, sender_name, sender_role, sender_dept_id, target_channel, body, priority, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.senderId,
    input.senderName,
    input.senderRole,
    input.senderDeptId ?? null,
    input.targetChannel || 'ALL',
    body,
    input.priority === 'urgent' ? 'urgent' : 'normal',
    now
  );

  return {
    id,
    senderId: input.senderId,
    senderName: input.senderName,
    senderRole: input.senderRole,
    senderDeptId: input.senderDeptId ?? null,
    targetChannel: input.targetChannel || 'ALL',
    body,
    priority: input.priority === 'urgent' ? 'urgent' : 'normal',
    createdAt: now,
  };
}
