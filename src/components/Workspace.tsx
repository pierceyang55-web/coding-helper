'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CaptureCard from './CaptureCard';
import HistoryList from './HistoryList';
import ModeTabs from './ModeTabs';
import ResultPanel from './ResultPanel';
import { DEFAULT_MODE, MODE_ORDER, MODES } from '@/lib/modes';
import { compressImage, deviceLabel, uuid } from '@/lib/image';
import { useI18n } from '@/lib/i18n';
import { getBrowserClient } from '@/lib/supabase/client';
import { imagePathsOf, type Mode, type Result, type Submission } from '@/lib/types';

interface Props {
  userId: string;
  email: string;
}

/** Whether the left rail is open, remembered per browser. */
const RAIL_KEY = 'coding-helper.rail';

/** Points the way the rail will move, not the way it is now. */
function Chevron({ open }: { open: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
      <path
        d={open ? 'M6.5 1.5 3 5l3.5 3.5' : 'M3.5 1.5 7 5l-3.5 3.5'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Workspace({ userId, email }: Props) {
  const supabase = useMemo(() => getBrowserClient(), []);

  /**
   * Passes to poll for, as `submissionId:mode`. Declared up here because kick()
   * adds to it; see the poll-fallback effect below for why it exists.
   */
  const [watching, setWatching] = useState<string[]>([]);
  const { t, locale, setLocale } = useI18n();

  /**
   * Fire a solve pass. The answer comes back over realtime, so the UI is
   * identical whether this device started the job or another one did, and the
   * route claims the row atomically so duplicate kicks are harmless.
   *
   * If the request never lands, say so. This used to swallow the failure, and
   * a misconfigured server looked exactly like a slow one: the tab sat on
   * "queued" forever with nothing anywhere to explain it. Only a row still
   * `queued` is marked — anything further along belongs to a run in flight.
   */
  const kick = useCallback(
    async (submissionId: string, mode: Mode) => {
      // Watch this pass until it settles, so the answer arrives even if
      // Realtime never delivers a thing.
      setWatching((prev) => {
        const key = `${submissionId}:${mode}`;
        return prev.includes(key) ? prev : [...prev, key];
      });

      let message: string | null = null;

      try {
        const res = await fetch('/api/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ submissionId, mode }),
        });
        if (res.ok) return;
        const body = await res.json().catch(() => ({}) as { error?: string });
        message = body.error ?? `The solver returned HTTP ${res.status}`;
      } catch (err) {
        message = err instanceof Error ? err.message : 'Could not reach the solver';
      }

      await supabase
        .from('results')
        .update({ status: 'error', error: message, updated_at: new Date().toISOString() })
        .eq('submission_id', submissionId)
        .eq('mode', mode)
        .eq('status', 'queued');
    },
    [supabase]
  );

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [resultsBySub, setResultsBySub] = useState<
    Record<string, Partial<Record<Mode, Result>>>
  >({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<Mode>(DEFAULT_MODE);
  const [language, setLanguage] = useState('python');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [showPhoto, setShowPhoto] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);

  // The left rail on a wide screen. Server and first paint both render it
  // open, so they match; a stored preference is applied right after mount.
  const [railOpen, setRailOpen] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(RAIL_KEY) === '0') setRailOpen(false);
    } catch {
      // Blocked storage — open is a fine default.
    }
  }, []);

  function toggleRail() {
    setRailOpen((open) => {
      const next = !open;
      try {
        window.localStorage.setItem(RAIL_KEY, next ? '1' : '0');
      } catch {
        // Not persisting is survivable.
      }
      return next;
    });
  }

  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;

  /**
   * Starting a new problem is just letting go of the active one: with nothing
   * selected the next upload creates a submission, and with something selected
   * it appends to it. One piece of state decides both, so the two paths cannot
   * disagree.
   *
   * It asks first because the photos you staged go with it, and because the
   * alternative — silently starting over when you meant to add a page — wastes
   * a whole pass.
   */
  function newProblem() {
    if (!window.confirm(t('capture.confirmNew'))) return;
    setHistoryOpen(false);
    // The picker lives in the rail; clearing the problem without showing it
    // would leave nowhere to put the next photo.
    setRailOpen(true);
    setActiveId(null);
    setUploadError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Escape closes the drawer, and the body does not scroll behind it.
  useEffect(() => {
    if (!historyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [historyOpen]);

  // ---------------------------------------------------------------- load --
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const { data: subs } = await supabase
        .from('submissions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30);

      if (cancelled) return;
      const list = (subs ?? []) as Submission[];
      setSubmissions(list);

      if (list.length) {
        const { data: res } = await supabase
          .from('results')
          .select('*')
          .in(
            'submission_id',
            list.map((s) => s.id)
          );

        if (cancelled) return;
        const map: Record<string, Partial<Record<Mode, Result>>> = {};
        for (const r of (res ?? []) as Result[]) {
          (map[r.submission_id] ??= {})[r.mode] = r;
        }
        setResultsBySub(map);
        setActiveId((cur) => cur ?? list[0].id);

        // Nothing is resumed here on purpose. A queued row is one nobody has
        // pressed a button for, and starting it on page load would spend money
        // the user did not ask to spend. If a request was lost — phone locked
        // before it went out — the tab still offers the button.
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [supabase, kick]);

  // ------------------------------------------------------------ realtime --
  //
  // The token has to reach Realtime before the channel subscribes. Realtime
  // runs the RLS policies against whatever token the socket carries, and the
  // browser client reads the session out of cookies asynchronously — subscribe
  // first and the socket is still anonymous, `auth.uid()` is null, every row
  // fails `auth.uid() = user_id`, and the channel joins successfully while
  // delivering nothing at all. Which is the worst possible failure: it looks
  // exactly like a slow answer.
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;

      const token = data.session?.access_token;
      if (token) supabase.realtime.setAuth(token);

      channel = subscribe();
    })();

    // A refreshed token has to be handed over too, or delivery stops the first
    // time the hour-long access token rolls over mid-answer.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) supabase.realtime.setAuth(session.access_token);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      if (channel) supabase.removeChannel(channel);
    };

    function subscribe() {
      return supabase
        .channel('coding-helper-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'submissions', filter: `user_id=eq.${userId}` },
          (payload) => {
            const row = payload.new as Submission;
            if (!row?.id) return;
            setSubmissions((prev) => {
              const rest = prev.filter((s) => s.id !== row.id);
              return [row, ...rest].sort((a, b) => b.created_at.localeCompare(a.created_at));
            });
            // A photo taken on another device jumps straight to the front here.
            if (payload.eventType === 'INSERT' && activeIdRef.current !== row.id) {
              setActiveId(row.id);
              setActiveMode(DEFAULT_MODE);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'results', filter: `user_id=eq.${userId}` },
          (payload) => {
            const row = payload.new as Result;
            if (!row?.id) return;
            setResultsBySub((prev) => ({
              ...prev,
              [row.submission_id]: { ...(prev[row.submission_id] ?? {}), [row.mode]: row },
            }));
          }
        )
        .subscribe();
    }
  }, [supabase, userId]);

  // -------------------------------------------------------- poll fallback --
  //
  // Realtime is the fast path, not the only one. It can go quiet for reasons
  // the page cannot see — a token that did not land, a phone that slept, a
  // network that dropped the socket, a WebSocket a captive portal blocked —
  // and when it does the answer is sitting in Postgres while the tab shows
  // nothing. So while a pass is in flight, ask.
  //
  // This runs only between pressing a button and that pass reaching a terminal
  // status, so an idle tab makes no requests at all.

  useEffect(() => {
    if (!watching.length) return;

    const subIds = Array.from(new Set(watching.map((w) => w.split(':')[0])));

    const poll = async () => {
      const { data } = await supabase.from('results').select('*').in('submission_id', subIds);
      if (!data?.length) return;

      const rows = data as Result[];
      setResultsBySub((prev) => {
        const next = { ...prev };
        for (const r of rows) {
          next[r.submission_id] = { ...(next[r.submission_id] ?? {}), [r.mode]: r };
        }
        return next;
      });

      // The title is written by whichever pass reads it first, and it arrives
      // over the same channel, so it needs the same fallback.
      const { data: subs } = await supabase
        .from('submissions')
        .select('*')
        .in('id', subIds);
      if (subs?.length) {
        setSubmissions((prev) =>
          prev.map((s) => (subs as Submission[]).find((n) => n.id === s.id) ?? s)
        );
      }

      const settled = new Set(
        rows
          .filter((r) => r.status !== 'queued' && r.status !== 'streaming')
          .map((r) => `${r.submission_id}:${r.mode}`)
      );
      if (settled.size) setWatching((prev) => prev.filter((w) => !settled.has(w)));
    };

    const t = setInterval(poll, 2000);
    return () => clearInterval(t);
  }, [watching, supabase]);

  // ------------------------------------------------------- ticking clock --
  const activeResults = activeId ? resultsBySub[activeId] ?? {} : {};
  const anyStreaming = MODE_ORDER.some((m) => activeResults[m]?.status === 'streaming');

  useEffect(() => {
    if (!anyStreaming) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [anyStreaming]);

  // --------------------------------------------------- active photo url ---
  const activeSubmission = submissions.find((s) => s.id === activeId) ?? null;

  // Joined into one string so a re-render that only refreshed the title (which
  // replaces the submission object) doesn't re-sign every photo.
  const activePaths = activeSubmission ? imagePathsOf(activeSubmission) : [];
  const pathsKey = activePaths.join('|');

  useEffect(() => {
    let cancelled = false;
    setImageUrls([]);
    setShowPhoto(false);

    const paths = pathsKey ? pathsKey.split('|') : [];
    if (!paths.length) return;

    (async () => {
      const { data } = await supabase.storage.from('problems').createSignedUrls(paths, 3600);
      if (cancelled) return;
      // Keep the user's page order rather than whatever the API returns.
      const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      setImageUrls(paths.map((p) => byPath.get(p)).filter((u): u is string => !!u));
    })();

    return () => {
      cancelled = true;
    };
  }, [supabase, pathsKey]);

  // -------------------------------------------------------------- upload --
  const handleFiles = useCallback(
    async (files: File[], mode: Mode) => {
      if (!files.length) return;
      setUploading(true);
      setUploadError(null);

      // Something selected means these are more pages of it, not a new
      // question. Letting go of it (the New problem button) is what starts
      // one.
      const appendTo = activeIdRef.current;

      try {
        const id = appendTo ?? uuid();

        // Compress and upload every page in parallel — on a phone the upload,
        // not the compression, is the wall, and these are independent objects.
        // The suffix is a fresh uuid, not an index, so appending to a problem
        // cannot collide with the pages already in the bucket.
        const paths = await Promise.all(
          files.map(async (file) => {
            const { blob } = await compressImage(file);
            const path = `${userId}/${id}-${uuid()}.jpg`;
            const { error: upErr } = await supabase.storage
              .from('problems')
              .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
            if (upErr) throw upErr;
            return path;
          })
        );

        if (appendTo) {
          // Re-read rather than trust local state: the other device may have
          // added a page since this one last heard about it.
          const { data: current, error: readErr } = await supabase
            .from('submissions')
            .select('image_path, image_paths')
            .eq('id', appendTo)
            .single();
          if (readErr) throw readErr;

          const merged = [...imagePathsOf(current as Submission), ...paths];

          const { error: updErr } = await supabase
            .from('submissions')
            .update({ image_paths: merged, title: null })
            .eq('id', appendTo);
          if (updErr) throw updErr;

          // Every existing answer was written without these pages, so it is
          // stale. Clear them all; the one you pressed and Fine re-run now.
          const { error: resetErr } = await supabase
            .from('results')
            .update({
              status: 'queued',
              content: '',
              error: null,
              model: null,
              elapsed_ms: null,
              input_tokens: null,
              output_tokens: null,
              started_at: null,
              updated_at: new Date().toISOString(),
            })
            .eq('submission_id', appendTo);
          if (resetErr) throw resetErr;

          setSubmissions((prev) =>
            prev.map((s) =>
              s.id === appendTo ? { ...s, image_paths: merged, title: null } : s
            )
          );
          setResultsBySub((prev) => ({ ...prev, [appendTo]: {} }));
          // Always open on the Fine tab after a submit.
          setActiveMode('fine');
          setUploading(false);

          kick(appendTo, mode);
          // Fine always runs on submit, whichever button was pressed.
          if (mode !== 'fine') kick(appendTo, 'fine');
          return;
        }

        const submission: Submission = {
          id,
          user_id: userId,
          image_path: paths[0],
          image_paths: paths,
          language,
          answer_locale: locale,
          title: null,
          device_label: deviceLabel(),
          created_at: new Date().toISOString(),
        };

        const { error: subErr } = await supabase.from('submissions').insert({
          id,
          user_id: userId,
          image_path: paths[0], // first page, for the pre-migration column
          image_paths: paths,
          language,
          answer_locale: locale,
          device_label: submission.device_label,
        });
        if (subErr) throw subErr;

        // A row per mode. The one you pressed and Fine start now.
        const { error: resErr } = await supabase.from('results').insert(
          MODE_ORDER.map((m) => ({ submission_id: id, user_id: userId, mode: m }))
        );
        if (resErr) throw resErr;

        // Optimistic — realtime will confirm a beat later.
        setSubmissions((prev) => [submission, ...prev]);
        setActiveId(id);
        // Always open on the Fine tab after a submit.
        setActiveMode('fine');
        setUploading(false);

        kick(id, mode);
        // Fine always runs on submit, whichever button was pressed.
        if (mode !== 'fine') kick(id, 'fine');
      } catch (err) {
        setUploading(false);
        setUploadError(err instanceof Error ? err.message : 'Upload failed');
      }
    },
    [language, locale, supabase, userId, kick]
  );

  // -------------------------------------------------------------- re-run --
  const rerun = useCallback(
    async (mode: Mode) => {
      if (!activeId) return;
      await supabase
        .from('results')
        .update({ status: 'queued', content: '', error: null, elapsed_ms: null })
        .eq('submission_id', activeId)
        .eq('mode', mode);

      kick(activeId, mode);
    },
    [activeId, supabase]
  );

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = '/login';
  }

  const activeResult = activeResults[activeMode];

  return (
    <div className="min-h-screen">
      {/* -------------------------------------------------------- header -- */}
      <header className="sticky top-0 z-20 border-b border-ink-800/80 bg-ink-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-3 sm:px-6">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent-fast/25 to-accent-fine/25 text-xs ring-1 ring-ink-700">
            ⌘
          </span>
          <h1 className="text-sm font-semibold tracking-tight">Coding Helper</h1>

          <span className="ml-auto hidden text-xs text-ink-600 sm:block">{email}</span>

          {/* Interface language only — switching costs nothing. The answer's
              language is fixed per submission, at upload. */}
          <button
            onClick={() => setLocale(locale === 'zh-TW' ? 'en' : 'zh-TW')}
            className="ml-auto rounded-lg px-2.5 py-1 text-xs font-medium text-ink-300 ring-1 ring-ink-700 transition hover:text-ink-100 sm:ml-0"
            title={locale === 'zh-TW' ? 'Switch to English' : '切換為繁體中文'}
          >
            {t('locale.switch')}
          </button>

          <button
            onClick={signOut}
            className="rounded-lg px-2.5 py-1 text-xs text-ink-400 ring-1 ring-ink-800 transition hover:text-ink-100"
          >
            {t('app.signOut')}
          </button>
        </div>
      </header>

      {/* ------------------------------------------------- rail handle -- */}
      {/* Fixed to the left edge and vertically centred, so it is in the same
          place no matter how far down the answer you have scrolled. Two
          buttons rather than one: the rail is a column on a wide screen and a
          drawer on a phone, and CSS picks which without a resize listener. */}
      <button
        onClick={toggleRail}
        aria-expanded={railOpen}
        aria-label={railOpen ? t('rail.collapse') : t('rail.expand')}
        title={railOpen ? t('rail.collapse') : t('rail.expand')}
        className="fixed left-0 top-1/2 z-30 hidden h-16 w-5 -translate-y-1/2 items-center justify-center rounded-r-lg border-y border-r border-ink-800 bg-ink-900/90 text-ink-500 backdrop-blur transition hover:w-6 hover:bg-ink-850 hover:text-ink-100 lg:flex"
      >
        <Chevron open={railOpen} />
      </button>
      <button
        onClick={() => setHistoryOpen((v) => !v)}
        aria-expanded={historyOpen}
        aria-label={historyOpen ? t('history.close') : t('history.open')}
        title={historyOpen ? t('history.close') : t('history.open')}
        className="fixed left-0 top-1/2 z-40 flex h-16 w-5 -translate-y-1/2 items-center justify-center rounded-r-lg border-y border-r border-ink-800 bg-ink-900/90 text-ink-500 backdrop-blur transition hover:text-ink-100 lg:hidden"
      >
        <Chevron open={historyOpen} />
      </button>

      <div
        className={[
          'mx-auto grid max-w-[1400px] gap-4 px-4 py-4 sm:px-6 sm:py-6',
          railOpen ? 'lg:grid-cols-[320px_1fr]' : 'lg:grid-cols-1',
        ].join(' ')}
      >
        {/* ------------------------------------------------------ left -- */}
        <div className={['space-y-4', railOpen ? '' : 'lg:hidden'].join(' ')}>
          <CaptureCard
            language={language}
            onLanguageChange={setLanguage}
            onSubmit={handleFiles}
            followUp={
              activeSubmission
                ? {
                    id: activeSubmission.id,
                    title: activeSubmission.title,
                    photoCount: imagePathsOf(activeSubmission).length,
                  }
                : null
            }
            busy={uploading}
            error={uploadError}
          />
          <div className="hidden lg:block">
            <HistoryList
              submissions={submissions}
              resultsBySub={resultsBySub}
              activeId={activeId}
              onSelect={setActiveId}
            />
          </div>
        </div>

        {/* ----------------------------------------------------- right -- */}
        <div className="flex min-h-[70vh] flex-col gap-3">
          {/* problem header */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900/60 px-4 py-3 backdrop-blur">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink-100">
                {activeSubmission
                  ? activeSubmission.title ?? t('problem.reading')
                  : loading
                    ? t('problem.loading')
                    : t('problem.none')}
              </p>
              {activeSubmission && (
                <p className="mt-0.5 text-[11px] text-ink-600">
                  {activeSubmission.language} ·{' '}
                  {new Date(activeSubmission.created_at).toLocaleTimeString()}
                  {activeSubmission.device_label ? ` · from ${activeSubmission.device_label}` : ''}
                </p>
              )}
            </div>

            {/* Beside the title, because what it releases is the title. A
                phone has no room for it there next to a thumbnail and a rerun
                button, so it wraps onto its own line at the width of the
                picker buttons rather than shrinking to an unreadable "+". */}
            {activeSubmission && (
              <button
                onClick={newProblem}
                className="order-last w-full shrink-0 rounded-xl bg-accent-medium/15 px-4 py-3 text-sm font-semibold text-accent-medium ring-1 ring-accent-medium/40 transition hover:bg-accent-medium/25 sm:order-none sm:w-auto sm:rounded-lg sm:px-2.5 sm:py-1 sm:text-[11px]"
              >
                + {t('app.newProblem')}
              </button>
            )}

            {imageUrls.length > 0 && (
              <button
                onClick={() => setShowPhoto((v) => !v)}
                className="relative shrink-0 overflow-hidden rounded-lg ring-1 ring-ink-700 transition hover:ring-ink-600"
                title={
                  imageUrls.length > 1
                    ? t('problem.showPhotos', { n: imageUrls.length })
                    : t('problem.showPhoto')
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrls[0]} alt="Captured problem" className="h-10 w-14 object-cover" />
                {imageUrls.length > 1 && (
                  <span className="absolute bottom-0 right-0 rounded-tl bg-ink-950/85 px-1 text-[10px] font-medium text-ink-200">
                    {imageUrls.length}
                  </span>
                )}
              </button>
            )}

            {activeSubmission && (
              <button
                onClick={() => rerun(activeMode)}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs text-ink-400 ring-1 ring-ink-800 transition hover:text-ink-100"
                title={t('problem.rerun', { mode: MODES[activeMode].label })}
              >
                ↻
              </button>
            )}
          </div>

          {showPhoto && imageUrls.length > 0 && (
            <div
              className={
                imageUrls.length > 1
                  ? 'flex gap-3 overflow-x-auto rounded-2xl ring-1 ring-ink-800'
                  : ''
              }
            >
              {imageUrls.map((url, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={url}
                  src={url}
                  alt={`Captured problem, page ${i + 1}`}
                  className={[
                    'max-h-[45vh] rounded-2xl object-contain',
                    imageUrls.length > 1 ? 'w-auto shrink-0' : 'w-full ring-1 ring-ink-800',
                  ].join(' ')}
                />
              ))}
            </div>
          )}

          {/* the three tabs */}
          <ModeTabs
            results={activeResults}
            active={activeMode}
            onChange={setActiveMode}
            now={now}
          />

          {/* the answer */}
          <div className="flex-1 overflow-hidden rounded-2xl border border-ink-800 bg-ink-900/40 backdrop-blur">
            <ResultPanel
              mode={activeMode}
              result={activeResult}
              hasSubmission={!!activeSubmission}
              onRun={() => rerun(activeMode)}
            />
          </div>

        </div>
      </div>

      {/* ------------------------------------------- history, on a phone -- */}
      {/* On a narrow screen the list used to sit under the answer, which with
          a ladder of solutions put it thousands of pixels down. It slides in
          from the left instead, over the answer, and closes when you pick. */}
      <div
        className={[
          'fixed inset-0 z-30 lg:hidden',
          historyOpen ? '' : 'pointer-events-none',
        ].join(' ')}
        aria-hidden={!historyOpen}
      >
        <div
          onClick={() => setHistoryOpen(false)}
          className={[
            'absolute inset-0 bg-ink-950/70 backdrop-blur-sm transition-opacity duration-200',
            historyOpen ? 'opacity-100' : 'opacity-0',
          ].join(' ')}
        />
        <div
          className={[
            'absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col',
            'border-r border-ink-800 bg-ink-950 shadow-2xl',
            'transition-transform duration-200 ease-out',
            historyOpen ? 'translate-x-0' : '-translate-x-full',
          ].join(' ')}
        >
          <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-ink-400 uppercase">
              {t('history.heading')}
            </h2>
            <button
              onClick={() => setHistoryOpen(false)}
              aria-label={t('history.close')}
              className="rounded-lg px-2 py-1 text-sm text-ink-400 transition hover:text-ink-100"
            >
              ✕
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <HistoryList
              submissions={submissions}
              resultsBySub={resultsBySub}
              activeId={activeId}
              onSelect={(id) => {
                setActiveId(id);
                setHistoryOpen(false);
              }}
              bare
            />
          </div>
        </div>
      </div>
    </div>
  );
}
