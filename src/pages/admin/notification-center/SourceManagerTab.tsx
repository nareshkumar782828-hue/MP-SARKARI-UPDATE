import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Edit2,
  ExternalLink,
  HelpCircle,
  Loader2,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_INDIA_NOTIFICATION_CATEGORIES,
  INDIA_STATES_AND_UTS,
} from '../../../data/indiaData';
import {
  deleteGovernmentSource,
  saveGovernmentSource,
  syncAllDefaultGovernmentSources,
  testSingleGovernmentSource,
} from '../../../services/notificationCenterService';
import type {
  GovLevel,
  GovSourceType,
  GovernmentNotification,
  GovernmentSource,
  SourceConnectionStatus,
} from '../../../types/portal';

interface SourceManagerTabProps {
  sources: GovernmentSource[];
  notifications: GovernmentNotification[];
  uid: string;
  adminEmail: string;
  onMessage: (msg: string, isError?: boolean) => void;
}

function getStatusBadgeMeta(status: SourceConnectionStatus): {
  label: string;
  classes: string;
  kind: 'connected' | 'blocked' | 'failed' | 'unsupported' | 'needs_config' | 'pending' | 'manual';
} {
  switch (status) {
    case 'connected':
      return {
        label: 'Connected',
        classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        kind: 'connected',
      };
    case 'blocked':
      return {
        label: 'Cloud IP Blocked',
        classes: 'bg-rose-50 text-rose-800 border-rose-200',
        kind: 'blocked',
      };
    case 'failed':
    case 'error':
      return {
        label: 'Failed',
        classes: 'bg-red-50 text-red-800 border-red-200',
        kind: 'failed',
      };
    case 'unsupported':
      return {
        label: 'Unsupported RSS/API',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
        kind: 'unsupported',
      };
    case 'needs_config':
      return {
        label: 'Needs Configuration',
        classes: 'bg-orange-50 text-orange-800 border-orange-200',
        kind: 'needs_config',
      };
    case 'pending':
      return {
        label: 'Pending Check',
        classes: 'bg-blue-50 text-blue-800 border-blue-200',
        kind: 'pending',
      };
    case 'manual':
    default:
      return {
        label: 'Manual Source',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
        kind: 'manual',
      };
  }
}

function getSourceTypeLabel(sourceType: GovSourceType): string {
  switch (sourceType) {
    case 'rss':
      return 'RSS Feed';
    case 'api':
      return 'Official JSON API';
    case 'sitemap':
      return 'XML Sitemap';
    case 'html':
      return 'Public Portal Monitor';
    case 'manual':
    default:
      return 'Manual Source (No auto-feed)';
  }
}

export function SourceManagerTab({
  sources,
  notifications,
  uid,
  adminEmail,
  onMessage,
}: SourceManagerTabProps) {
  const [filterLevel, setFilterLevel] = useState<'ALL' | GovLevel>('ALL');
  const [filterType, setFilterType] = useState<'ALL' | GovSourceType>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GovernmentSource | undefined>(undefined);

  const [testingSourceId, setTestingSourceId] = useState<string | null>(null);
  const [syncingDefaults, setSyncingDefaults] = useState(false);

  const [departmentName, setDepartmentName] = useState('');
  const [govLevel, setGovLevel] = useState<GovLevel>('Central');
  const [state, setState] = useState('All India');
  const [category, setCategory] = useState(ALL_INDIA_NOTIFICATION_CATEGORIES[0].name);
  const [officialUrl, setOfficialUrl] = useState('');
  const [rssFeedUrl, setRssFeedUrl] = useState('');
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [sourceType, setSourceType] = useState<GovSourceType>('rss');
  const [isEnabled, setIsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const statusCounts = useMemo(() => {
    let connected = 0;
    let blocked = 0;
    let failed = 0;
    let unsupported = 0;
    let needsConfig = 0;
    let manual = 0;
    let pending = 0;
    for (const s of sources) {
      if (s.connectionStatus === 'connected') connected++;
      else if (s.connectionStatus === 'blocked') blocked++;
      else if (s.connectionStatus === 'failed' || s.connectionStatus === 'error') failed++;
      else if (s.connectionStatus === 'unsupported') unsupported++;
      else if (s.connectionStatus === 'needs_config') needsConfig++;
      else if (s.connectionStatus === 'pending') pending++;
      else manual++;
    }
    return { connected, blocked, failed, unsupported, needsConfig, manual, pending };
  }, [sources]);

  const filteredSources = useMemo(() => {
    return sources.filter((s) => {
      if (filterLevel !== 'ALL' && s.govLevel !== filterLevel) return false;
      if (filterType !== 'ALL' && s.sourceType !== filterType) return false;
      if (filterStatus !== 'ALL') {
        if (filterStatus === 'failed') {
          if (s.connectionStatus !== 'failed' && s.connectionStatus !== 'error') return false;
        } else if (s.connectionStatus !== filterStatus) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          s.departmentName.toLowerCase().includes(q) ||
          s.state.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.officialUrl.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [sources, filterLevel, filterType, filterStatus, search]);

  const openAdd = () => {
    setEditing(undefined);
    setDepartmentName('');
    setGovLevel('Central');
    setState('All India');
    setCategory(ALL_INDIA_NOTIFICATION_CATEGORIES[0].name);
    setOfficialUrl('');
    setRssFeedUrl('');
    setApiEndpoint('');
    setSourceType('rss');
    setIsEnabled(true);
    setModalOpen(true);
  };

  const openEdit = (src: GovernmentSource) => {
    setEditing(src);
    setDepartmentName(src.departmentName);
    setGovLevel(src.govLevel);
    setState(src.state);
    setCategory(src.category);
    setOfficialUrl(src.officialUrl);
    setRssFeedUrl(src.rssFeedUrl || '');
    setApiEndpoint(src.apiEndpoint || '');
    setSourceType(src.sourceType);
    setIsEnabled(src.isEnabled);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!departmentName.trim() || !officialUrl.trim().startsWith('http')) {
      onMessage('Valid Department Name and Official URL (http/https) are required.', true);
      return;
    }
    setSaving(true);
    try {
      await saveGovernmentSource(
        uid,
        adminEmail,
        {
          departmentName,
          govLevel,
          state,
          category,
          officialUrl,
          rssFeedUrl,
          apiEndpoint,
          sourceType,
          isEnabled,
        },
        editing
      );
      setModalOpen(false);
      onMessage(editing ? 'Official source updated.' : 'New official source added.');
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Failed to save source.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (src: GovernmentSource) => {
    try {
      await saveGovernmentSource(
        uid,
        adminEmail,
        {
          departmentName: src.departmentName,
          govLevel: src.govLevel,
          state: src.state,
          category: src.category,
          officialUrl: src.officialUrl,
          rssFeedUrl: src.rssFeedUrl,
          apiEndpoint: src.apiEndpoint,
          sourceType: src.sourceType,
          isEnabled: !src.isEnabled,
        },
        src
      );
      onMessage(`${src.departmentName} ${!src.isEnabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Failed to toggle source.', true);
    }
  };

  const handleTestSource = async (src: GovernmentSource) => {
    setTestingSourceId(src.id);
    try {
      const { outcome, newItemsAdded, duplicatesSkipped } = await testSingleGovernmentSource(
        uid,
        adminEmail,
        src,
        notifications
      );
      if (outcome.connectionStatus === 'connected') {
        onMessage(
          `Connected: ${src.departmentName} returned ${outcome.itemsFound} official items (${newItemsAdded} new, ${duplicatesSkipped} existing).`
        );
      } else {
        onMessage(
          `${src.departmentName} → ${getStatusBadgeMeta(outcome.connectionStatus).label}: ${outcome.errorMessage || 'No public feed detected.'}`,
          outcome.connectionStatus === 'failed'
        );
      }
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Failed to test official source.', true);
    } finally {
      setTestingSourceId(null);
    }
  };

  const handleSyncDefaults = async () => {
    setSyncingDefaults(true);
    try {
      const res = await syncAllDefaultGovernmentSources(uid, adminEmail, sources);
      onMessage(
        `Synced Official MP & Central Govt Portals: ${res.added} added, ${res.updated} updated. Click "Test Source" or "Run Check Now" to verify live status.`
      );
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Failed to sync default portals.', true);
    } finally {
      setSyncingDefaults(false);
    }
  };

  const handleDelete = async (src: GovernmentSource) => {
    try {
      await deleteGovernmentSource(uid, adminEmail, src);
      onMessage(`Removed source: ${src.departmentName}`);
    } catch (err) {
      onMessage(err instanceof Error ? err.message : 'Failed to delete source.', true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Source Connection Health Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-emerald-700">Connected</p>
          <p className="text-lg font-extrabold text-emerald-900 tabular-nums">{statusCounts.connected}</p>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-rose-700">Blocked / WAF</p>
          <p className="text-lg font-extrabold text-rose-900 tabular-nums">{statusCounts.blocked}</p>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-red-700">Failed</p>
          <p className="text-lg font-extrabold text-red-900 tabular-nums">{statusCounts.failed}</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-amber-800">Unsupported RSS/API</p>
          <p className="text-lg font-extrabold text-amber-950 tabular-nums">{statusCounts.unsupported}</p>
        </div>
        <div className="bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-orange-800">Needs Config</p>
          <p className="text-lg font-extrabold text-orange-950 tabular-nums">{statusCounts.needsConfig}</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-blue-700">Pending Check</p>
          <p className="text-lg font-extrabold text-blue-950 tabular-nums">{statusCounts.pending}</p>
        </div>
        <div className="bg-slate-100 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] font-semibold text-slate-600">Manual Source</p>
          <p className="text-lg font-extrabold text-slate-900 tabular-nums">{statusCounts.manual}</p>
        </div>
      </div>

      {/* Filters & Top Action Buttons */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search department, state, or URL..."
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs w-full sm:w-56"
          />
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value as 'ALL' | GovLevel)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="ALL">All Levels (Central &amp; State)</option>
            <option value="Central">Central Government</option>
            <option value="State">State Government</option>
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'ALL' | GovSourceType)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="ALL">All Source Types</option>
            <option value="rss">RSS Feed</option>
            <option value="api">Official JSON API</option>
            <option value="sitemap">XML Sitemap</option>
            <option value="html">Public Portal Monitor</option>
            <option value="manual">Manual Source</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="ALL">All Connection Statuses</option>
            <option value="connected">Connected</option>
            <option value="blocked">Cloud IP Blocked / WAF</option>
            <option value="failed">Failed</option>
            <option value="unsupported">Unsupported RSS/API</option>
            <option value="needs_config">Needs Configuration</option>
            <option value="pending">Pending Check</option>
            <option value="manual">Manual Source</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSyncDefaults()}
            disabled={syncingDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 cursor-pointer disabled:opacity-60"
          >
            {syncingDefaults ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Database className="w-3.5 h-3.5" />
            )}
            <span>Sync Default Govt Portals</span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Official Source</span>
          </button>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5 text-xs text-blue-900">
        Honest Monitoring Policy: Every portal is checked strictly via official RSS, JSON API, XML
        Sitemap, or <code>robots.txt</code>-permitted public notice links. Portals blocking automated
        requests or requiring JavaScript SPAs are marked transparently as{' '}
        <strong>Failed</strong> or <strong>Unsupported RSS/API</strong>—never fake &ldquo;Connected&rdquo;.
      </div>

      {/* Sources Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredSources.map((src) => {
          const badge = getStatusBadgeMeta(src.connectionStatus);
          const isTestingThis = testingSourceId === src.id;

          return (
            <div
              key={src.id}
              className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                src.isEnabled ? 'border-slate-200' : 'border-slate-200 opacity-70'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{src.departmentName}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {src.govLevel} • {src.state} • {src.category}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 ${badge.classes}`}
                  >
                    {badge.kind === 'connected' && <CheckCircle2 className="w-3 h-3" />}
                    {(badge.kind === 'blocked' || badge.kind === 'failed' || badge.kind === 'unsupported') && (
                      <AlertCircle className="w-3 h-3" />
                    )}
                    {badge.kind === 'needs_config' && <HelpCircle className="w-3 h-3" />}
                    {badge.kind === 'pending' && <Clock className="w-3 h-3" />}
                    <span>{badge.label}</span>
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p className="truncate">
                    <strong>Official URL:</strong>{' '}
                    <a
                      href={src.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-800 hover:underline"
                    >
                      {src.officialUrl}
                    </a>
                  </p>
                  {src.rssFeedUrl && (
                    <p className="truncate">
                      <strong>{src.sourceType === 'sitemap' ? 'Sitemap URL:' : 'RSS Feed:'}</strong>{' '}
                      {src.rssFeedUrl}
                    </p>
                  )}
                  {src.apiEndpoint && (
                    <p className="truncate">
                      <strong>
                        {src.sourceType === 'api' ? 'API Endpoint:' : 'Notice Page URL:'}
                      </strong>{' '}
                      {src.apiEndpoint}
                    </p>
                  )}
                  <p>
                    <strong>Method:</strong> {getSourceTypeLabel(src.sourceType)}
                    {typeof src.lastItemsFound === 'number' && src.connectionStatus === 'connected' && (
                      <span className="ml-2 text-emerald-700 font-semibold">
                        • {src.lastItemsFound} items fetched
                      </span>
                    )}
                    {src.lastCheckedAt && (
                      <span className="ml-2 text-slate-500">
                        • Checked: {new Date(src.lastCheckedAt).toLocaleString('en-IN')}
                      </span>
                    )}
                  </p>
                  {src.lastSuccessfulFetch && (
                    <p className="text-emerald-700">
                      Last successful fetch: {new Date(src.lastSuccessfulFetch).toLocaleString('en-IN')}
                    </p>
                  )}
                  {src.errorMessage && (
                    <p
                      className={`border rounded px-2 py-1 mt-1 ${
                        badge.kind === 'blocked'
                          ? 'text-rose-800 bg-rose-50 border-rose-200'
                          : badge.kind === 'failed'
                          ? 'text-red-700 bg-red-50 border-red-200'
                          : badge.kind === 'unsupported'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-slate-700 bg-slate-50 border-slate-200'
                      }`}
                    >
                      {src.errorMessage}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <a
                  href={src.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Portal</span>
                </a>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isTestingThis}
                    onClick={() => void handleTestSource(src)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-[#0b1f3b] hover:bg-blue-900 text-white cursor-pointer disabled:opacity-60"
                  >
                    {isTestingThis ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Activity className="w-3 h-3" />
                    )}
                    <span>{isTestingThis ? 'Testing...' : 'Test Source'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggle(src)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border ${
                      src.isEnabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-300'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{src.isEnabled ? 'Enabled' : 'Disabled'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(src)}
                    className="p-1.5 rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
                    title="Edit source"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(src)}
                    className="p-1.5 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Delete source"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Source Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editing ? 'Edit Official Source' : 'Add Official Government Source'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department / Portal Name *
                </label>
                <input
                  type="text"
                  required
                  value={departmentName}
                  onChange={(e) => setDepartmentName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Government Level
                  </label>
                  <select
                    value={govLevel}
                    onChange={(e) => setGovLevel(e.target.value as GovLevel)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="Central">Central</option>
                    <option value="State">State</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State / UT
                  </label>
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {INDIA_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notification Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {ALL_INDIA_NOTIFICATION_CATEGORIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Source Monitoring Strategy
                  </label>
                  <select
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value as GovSourceType)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="rss">RSS / Atom Feed</option>
                    <option value="api">Official JSON API</option>
                    <option value="sitemap">XML Sitemap</option>
                    <option value="html">Public Portal Notice Extractor</option>
                    <option value="manual">Manual Source (No Feed)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Website URL *
                </label>
                <input
                  type="url"
                  required
                  value={officialUrl}
                  onChange={(e) => setOfficialUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              {(sourceType === 'rss' || sourceType === 'sitemap') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {sourceType === 'sitemap' ? 'XML Sitemap URL' : 'RSS Feed URL'}
                  </label>
                  <input
                    type="url"
                    value={rssFeedUrl}
                    onChange={(e) => setRssFeedUrl(e.target.value)}
                    placeholder={sourceType === 'sitemap' ? 'https://.../sitemap.xml' : 'https://.../rss.xml'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              )}
              {(sourceType === 'api' || sourceType === 'html') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {sourceType === 'api'
                      ? 'Official JSON API Endpoint'
                      : 'Public Notices / Orders Subpage URL (Optional)'}
                  </label>
                  <input
                    type="url"
                    value={apiEndpoint}
                    onChange={(e) => setApiEndpoint(e.target.value)}
                    placeholder={
                      sourceType === 'api'
                        ? 'https://.../api/notices'
                        : 'https://.../notifications (leave blank to check Official URL)'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              )}
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                />
                <span>Source Enabled for Monitoring</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-900 text-white hover:bg-blue-950 cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Source'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
