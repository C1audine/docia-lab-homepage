'use client'

import React, { useEffect, useState } from 'react'
import type { UnpublishedRelation } from '../../../shared/workflow.ts'

type ReviewState = 'draft' | 'inReview' | 'published' | 'withdrawn'
type Role = 'editor' | 'publisher' | 'admin'
type Target =
  | { kind: 'collection'; collection: string; id: string; name: string }
  | { kind: 'global'; collection: null; id: string; name: string }

const STATE_LABEL: Record<ReviewState, string> = {
  draft: '草稿',
  inReview: '待审核',
  published: '已发布',
  withdrawn: '已撤回',
}

export function WorkflowPanel() {
  const [target, setTarget] = useState<Target | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [version, setVersion] = useState<any>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [relations, setRelations] = useState<UnpublishedRelation[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(() => {
    void load()
  }, [])

  async function load() {
    setRelations([])
    try {
      const parsed = parseTarget()
      if (!parsed) return
      const [meResponse, versionResponse] = await Promise.all([
        fetch('/api/users/me', { credentials: 'same-origin' }),
        fetch(versionUrl(parsed), { credentials: 'same-origin' }),
      ])
      if (!meResponse.ok) throw new Error('无法读取当前账号')
      const me = await meResponse.json()
      const versionData = versionResponse.ok ? await versionResponse.json() : { docs: [] }
      setTarget(parsed)
      setRole(me.user?.role || null)
      setVersion(versionData.docs?.[0] || null)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法加载审核状态')
    }
  }

  async function act(action: 'submit' | 'publish' | 'withdraw') {
    setRelations([])
    if (!target) return
    const versionId = version?.id == null ? '' : String(version.id)
    if (!versionId) {
      setError('请先保存草稿，再提交审核。')
      return
    }
    setBusy(action)
    setError('')
    try {
      const response = await fetch(`/api/workflow/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          target: target.kind === 'collection'
            ? { kind: 'collection', slug: target.collection, id: target.id }
            : { kind: 'global', slug: target.name },
          versionId,
          reason,
        }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (body?.error?.code === 'UNPUBLISHED_RELATION' && Array.isArray(body.error.relations)) {
          setRelations(body.error.relations)
        }
        throw new Error(body?.error?.message || `操作失败（HTTP ${response.status}）`)
      }
      setMessage(action === 'submit' ? '已提交审核，等待发布者处理。' : action === 'publish' ? '发布成功，公开快照已更新。' : '已撤回。')
      setTimeout(() => window.location.reload(), 500)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '操作失败')
    } finally {
      setBusy('')
    }
  }

  if (!target) {
    return error ? <div className="docia-workflow docia-workflow--error">{error}</div> : null
  }
  if (!version) {
    return (
      <div className="docia-workflow">
        <strong>审核发布</strong>
        <span>请先保存草稿，审核面板会显示可提交的版本。</span>
      </div>
    )
  }

  const state = String(version.version?.review?.state || version.version?._status || 'draft') as ReviewState
  const canPublish = role === 'publisher' || role === 'admin'
  const canSubmit = state === 'draft' || state === 'withdrawn'
  const canWithdraw = state === 'published' && canPublish
  const canPublishNow = state === 'inReview' && canPublish

  return (
    <section className="docia-workflow" aria-label="审核发布">
      <div className="docia-workflow__head">
        <strong>审核发布</strong>
        <span className={`docia-workflow__state docia-workflow__state--${state}`}>{STATE_LABEL[state] || state}</span>
        <button type="button" className="docia-workflow__link" onClick={() => void load()}>刷新版本</button>
      </div>
      <p className="docia-workflow__hint">
        当前绑定版本：<code>{String(version.id)}</code>。保存新修改后需刷新版本再提交。
      </p>
      {(canPublishNow || canWithdraw) && (
        <label className="docia-workflow__reason">
          操作说明（可选）
          <input value={reason} onChange={event => setReason(event.target.value)} maxLength={500} />
        </label>
      )}
      <div className="docia-workflow__actions">
        {canSubmit && (
          <button type="button" className="docia-workflow__button" disabled={Boolean(busy)} onClick={() => void act('submit')}>
            {busy === 'submit' ? '提交中…' : '提交审核'}
          </button>
        )}
        {canPublishNow && (
          <button type="button" className="docia-workflow__button docia-workflow__button--primary" disabled={Boolean(busy)} onClick={() => void act('publish')}>
            {busy === 'publish' ? '发布中…' : '审核并发布'}
          </button>
        )}
        {canWithdraw && (
          <button type="button" className="docia-workflow__button docia-workflow__button--danger" disabled={Boolean(busy)} onClick={() => void act('withdraw')}>
            {busy === 'withdraw' ? '撤回中…' : '撤回公开版本'}
          </button>
        )}
        {state === 'inReview' && !canPublish && <span>等待发布者审核；编辑者不能直接发布。</span>}
        {state === 'published' && !canPublish && <span>已发布。修改会保存为新草稿，旧公开版本保持不变。</span>}
      </div>
      {message && <p className="docia-workflow__message">{message}</p>}
      {error && (
        <div className="docia-workflow__error" role="alert">
          {error}
          {/* 在新标签页审核关联内容，保留当前记录和已填写的操作说明。 */}
          {relations.map(({ collection, id, label }) => (
            <a
              key={collection + '/' + id}
              className="docia-workflow__relation"
              href={`/admin/collections/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {label} ↗
            </a>
          ))}
        </div>
      )}
    </section>
  )
}

function parseTarget(): Target | null {
  if (typeof window === 'undefined') return null
  const parts = window.location.pathname.split('/').filter(Boolean)
  if (parts[0] !== 'admin' || !parts[1]) return null
  if (parts[1] === 'collections' && parts[2] && parts[3]) {
    return { kind: 'collection', collection: parts[2], id: parts[3], name: parts[2] }
  }
  if (parts[1] === 'globals' && parts[2]) {
    return { kind: 'global', collection: null, id: parts[2], name: parts[2] }
  }
  return null
}

function versionUrl(target: Target): string {
  const query = new URLSearchParams({ limit: '1', depth: '0', sort: '-updatedAt' })
  if (target.kind === 'collection') {
    query.set('where[parent][equals]', target.id)
    return `/api/${target.collection}/versions?${query}`
  }
  query.set('where[latest][equals]', 'true')
  return `/api/globals/${target.name}/versions?${query}`
}
