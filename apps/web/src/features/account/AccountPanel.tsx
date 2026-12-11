import { LogOut, MonitorSmartphone, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { syncController, useSession, useSyncStatus } from "../../lib/app.ts";
import { config } from "../../lib/config.ts";
import { syncLabel } from "../../lib/sync.ts";

interface Gis {
  initialize(cfg: {
    client_id: string;
    callback: (r: { credential: string }) => void;
    use_fedcm_for_button?: boolean;
  }): void;
  renderButton(el: HTMLElement, opts: Record<string, string | number>): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: Gis } };
  }
}

let onCredential: (credential: string) => void = () => {};
let initialized = false;

/** The GIS script is loaded by index.html (async); wait for it, up to ~10 s. */
async function waitForGis(): Promise<Gis | undefined> {
  for (let i = 0; i < 100; i++) {
    const gis = window.google?.accounts?.id;
    if (gis) {
      if (!initialized) {
        gis.initialize({
          client_id: config.googleClientId,
          callback: (r) => onCredential(r.credential),
        });
        initialized = true;
      }
      return gis;
    }
    await new Promise<void>((r) => {
      setTimeout(r, 100);
    });
  }
  return undefined;
}

function GoogleButton({ onError }: { onError: (msg: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    onCredential = (credential) => {
      syncController.signIn(credential).catch((error: unknown) => {
        console.warn("sign-in failed", error);
        onError("Sign-in failed. Your progress is still saved on this device.");
      });
    };
    void waitForGis().then((gis) => {
      if (!alive) {
        return;
      }
      if (!gis || !ref.current) {
        setMissing(true);
        return;
      }
      const dark = matchMedia("(prefers-color-scheme: dark)").matches;
      gis.renderButton(ref.current, {
        type: "standard",
        theme: dark ? "filled_black" : "outline",
        size: "large",
        text: "signin_with",
        shape: "pill",
      });
    });
    return () => {
      alive = false;
    };
  }, [onError]);
  return (
    <div>
      {/* GIS renders in an iframe; a light color-scheme keeps Chrome from painting it opaque white on a dark page. */}
      <div ref={ref} data-testid="sign-in" className="min-h-11 [color-scheme:light]" />
      {missing && (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign-in is unavailable right now (the Google script did not load).
        </p>
      )}
    </div>
  );
}

export function AccountPanel() {
  const session = useSession();
  const status = useSyncStatus();
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [leaving, setLeaving] = useState<"here" | "everywhere">();
  const headingId = useId();
  const attempt = (fn: () => Promise<void>, failure: string) => {
    setError(undefined);
    fn().catch((error_: unknown) => {
      console.warn(failure, error_);
      setError(failure);
    });
  };
  const leave = (keep: boolean) => {
    const everywhere = leaving === "everywhere";
    setLeaving(undefined);
    attempt(
      () =>
        everywhere ? syncController.signOutEverywhere({ keep }) : syncController.signOut({ keep }),
      everywhere
        ? "Could not reach the sync server to sign out other devices. Try again online."
        : "Sign-out failed.",
    );
  };
  const btn =
    "inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700";
  return (
    <section
      aria-labelledby={headingId}
      className="mt-8 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 id={headingId} className="font-semibold">
        Sync
      </h2>
      {session ? (
        <>
          <p className="mt-1 text-sm" data-testid="signed-in">
            Signed in. {syncLabel(status)}
            {status.lastSyncedAt && status.state === "idle" && (
              <> at {status.lastSyncedAt.toLocaleTimeString()}</>
            )}
            .
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void syncController.syncNow()} className={btn}>
              <RefreshCw aria-hidden className="size-4" /> Sync now
            </button>
            <button
              type="button"
              data-testid="sign-out"
              onClick={() => setLeaving("here")}
              className={btn}
            >
              <LogOut aria-hidden className="size-4" /> Sign out
            </button>
            <button
              type="button"
              data-testid="sign-out-all"
              onClick={() => setLeaving("everywhere")}
              className={btn}
            >
              <MonitorSmartphone aria-hidden className="size-4" /> Sign out everywhere
            </button>
          </div>
          {leaving && (
            <div
              data-testid="sign-out-choice"
              className="mt-3 rounded-lg border border-slate-300 p-3 text-sm dark:border-slate-700"
            >
              <p>
                {leaving === "everywhere"
                  ? "Sign out on all your devices. "
                  : "Sign out on this device. "}
                Keep this account&apos;s progress on this device, or remove it (for a shared
                device)?
                {status.pending > 0 &&
                  ` ${status.pending} answers have not synced yet; removing them loses them.`}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="sign-out-keep"
                  onClick={() => leave(true)}
                  className={btn}
                >
                  Keep on this device
                </button>
                <button
                  type="button"
                  data-testid="sign-out-remove"
                  onClick={() => leave(false)}
                  className={btn}
                >
                  <Trash2 aria-hidden className="size-4" /> Remove from this device
                </button>
                <button type="button" onClick={() => setLeaving(undefined)} className={btn}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          <div className="mt-3">
            {confirmDelete ? (
              <div className="rounded-lg border border-rose-300 p-3 text-sm dark:border-rose-800">
                <p>
                  Delete everything the sync server holds for you (review history and sessions) and
                  sign out? Progress made on this device stays here as signed-out progress.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="delete-synced-data-confirm"
                    onClick={() =>
                      attempt(
                        () => syncController.deleteSyncedData(),
                        "Could not delete the synced data. Try again online.",
                      )
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-rose-700 px-3 font-medium text-white"
                  >
                    <Trash2 aria-hidden className="size-4" /> Delete synced data
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className={btn}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                data-testid="delete-synced-data"
                onClick={() => setConfirmDelete(true)}
                className={btn}
              >
                <Trash2 aria-hidden className="size-4" /> Delete my synced data
              </button>
            )}
          </div>
        </>
      ) : status.askMerge ? (
        <div data-testid="merge-question" className="mt-2 text-sm">
          <p className="font-medium">Add this device&apos;s progress to your account?</p>
          <p className="mt-1 text-slate-700 dark:text-slate-300">
            This device has progress made while signed out. Add it to the account you signed in
            with, or keep it aside on this device and start from the account&apos;s progress.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="merge-yes"
              onClick={() => attempt(() => syncController.answerMerge(true), "Sign-in failed.")}
              className={btn}
            >
              Add it to my account
            </button>
            <button
              type="button"
              data-testid="merge-no"
              onClick={() => attempt(() => syncController.answerMerge(false), "Sign-in failed.")}
              className={btn}
            >
              Keep it aside
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
            Your progress is saved on this device. Sign in to sync it across devices (optional).
          </p>
          <div className="mt-3">
            <GoogleButton onError={setError} />
          </div>
        </>
      )}
      <p aria-live="polite" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
        {error ?? status.message}
      </p>
    </section>
  );
}
