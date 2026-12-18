import { BUILD_DEFS, HB_CHECK_INTERVAL_MS, HB_SEND_INTERVAL_MS, HB_TIMEOUT_MS } from './constants';
import type { BuildId, OnlineAction } from './types';

interface FirebaseRuntime {
  db: unknown;
  auth: unknown;
  doc: (...args: unknown[]) => unknown;
  getDoc: (ref: unknown) => Promise<{ exists: () => boolean; data: () => Record<string, unknown> }>;
  setDoc: (ref: unknown, data: Record<string, unknown>) => Promise<void>;
  updateDoc: (ref: unknown, data: Record<string, unknown>) => Promise<void>;
  onSnapshot: (
    ref: unknown,
    cb: (snap: { exists: () => boolean; data: () => Record<string, unknown> }) => void,
    errCb: (err: unknown) => void
  ) => () => void;
}

export interface OnlineCallbacks {
  onStatus: (msg: string, tone: 'neutral' | 'ok' | 'err') => void;
  onWaitingRoomCreated: (roomCode: string) => void;
  onMatchStart: (seed: number, builds: [BuildId, BuildId], shareMode: boolean, myPlayerIdx: 0 | 1, roomCode: string) => void;
  onRemoteActions: (actions: OnlineAction[]) => void;
  onOpponentLeft: (reason: string) => void;
}

declare global {
  interface Window {
    __app_id?: string;
    __firebase_config?: string;
    __initial_auth_token?: string;
  }
}

export class OnlineRoomManager {
  private fb: FirebaseRuntime | null = null;
  private uid: string | null = null;
  private ready = false;

  public isOnline = false;
  public myPlayerIdx: 0 | 1 = 0;
  public roomCode: string | null = null;
  public matchStarted = false;

  private unsubscribe: (() => void) | null = null;
  private remoteActionsCache: OnlineAction[] = [];
  private sendingAction = false;

  private myHbSeq = 0;
  private lastOppHbValue = -1;
  private lastOppHbLocalMs = 0;
  private hbSendTimer: number | null = null;
  private hbCheckTimer: number | null = null;
  private opponentLeftHandled = false;

  private appId = 'buzz-rogue-duel';
  private cb: OnlineCallbacks;

  constructor(callbacks: OnlineCallbacks) {
    this.cb = callbacks;
    if (typeof window !== 'undefined' && window.__app_id) {
      this.appId = window.__app_id;
    }
  }

  public async init(): Promise<void> {
    try {
      const rawCfg = typeof window !== 'undefined' ? window.__firebase_config : undefined;
      if (!rawCfg) {
        this.cb.onStatus('ローカル環境です（1台で2人対戦がすぐ遊べます）', 'neutral');
        return;
      }

      const firebaseConfig = JSON.parse(rawCfg);
      const appUrl = 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
      const authUrl = 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
      const fsUrl = 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

      const [appMod, authMod, fsMod] = await Promise.all([
        import(/* @vite-ignore */ appUrl),
        import(/* @vite-ignore */ authUrl),
        import(/* @vite-ignore */ fsUrl)
      ]);

      const app = appMod.initializeApp(firebaseConfig);
      const db = fsMod.getFirestore(app);
      const auth = authMod.getAuth(app);

      const initialToken = typeof window !== 'undefined' ? window.__initial_auth_token : undefined;
      if (initialToken) {
        const cred = await authMod.signInWithCustomToken(auth, initialToken);
        this.uid = cred.user.uid;
      } else {
        const cred = await authMod.signInAnonymously(auth);
        this.uid = cred.user.uid;
      }

      this.fb = {
        db,
        auth,
        doc: fsMod.doc,
        getDoc: fsMod.getDoc,
        setDoc: fsMod.setDoc,
        updateDoc: fsMod.updateDoc,
        onSnapshot: fsMod.onSnapshot
      };
      this.ready = true;
      this.cb.onStatus('オンライン対戦の準備が完了しました', 'ok');
    } catch {
      this.ready = false;
      this.cb.onStatus('オンライン未接続（ローカル対戦は100%正常動作します）', 'neutral');
    }
  }

  public isReady(): boolean {
    return this.ready && !!this.fb && !!this.uid;
  }

  public async createRoom(p0Build: BuildId, shareMode: boolean): Promise<void> {
    if (!this.isReady() || !this.fb || !this.uid) {
      this.cb.onStatus('オンライン接続が設定されていません（ローカル対戦をご利用ください）', 'err');
      return;
    }

    this.cb.onStatus('ルームを作成中...', 'neutral');
    try {
      let code = '';
      let roomRef: unknown = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        code = String(Math.floor(1000 + Math.random() * 9000));
        roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', code);
        const snap = await this.fb.getDoc(roomRef);
        if (!snap.exists() || snap.data().status === 'finished' || snap.data().status === 'abandoned') {
          break;
        }
        code = '';
      }

      if (!code || !roomRef) {
        this.cb.onStatus('ルーム作成に失敗しました。再試行してください', 'err');
        return;
      }

      const now = Date.now();
      const seed = Math.floor(100000 + Math.random() * 899999999);

      await this.fb.setDoc(roomRef, {
        roomCode: code,
        seed,
        shareMode,
        p0Build,
        p1Build: 'power',
        status: 'waiting',
        hostUid: this.uid,
        guestUid: null,
        hb0: 1,
        hb1: 0,
        leftBy: null,
        actions: [],
        createdAt: now,
        updatedAt: now
      });

      this.isOnline = true;
      this.myPlayerIdx = 0;
      this.roomCode = code;
      this.remoteActionsCache = [];
      this.matchStarted = false;
      this.opponentLeftHandled = false;

      this.cb.onWaitingRoomCreated(code);
      this.subscribeRoom(code);
    } catch {
      this.cb.onStatus('ルーム作成エラーが発生しました', 'err');
    }
  }

  public async joinRoom(codeRaw: string, p1Build: BuildId): Promise<void> {
    if (!this.isReady() || !this.fb || !this.uid) {
      this.cb.onStatus('オンライン接続が設定されていません（ローカル対戦をご利用ください）', 'err');
      return;
    }

    const code = codeRaw.trim();
    if (!/^\d{4}$/.test(code)) {
      this.cb.onStatus('4桁の数字コードを入力してください', 'err');
      return;
    }

    this.cb.onStatus('ルームを検索中...', 'neutral');
    try {
      const roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', code);
      const snap = await this.fb.getDoc(roomRef);
      if (!snap.exists()) {
        this.cb.onStatus('ルームが見つかりません', 'err');
        return;
      }

      const data = snap.data();
      if (data.status !== 'waiting') {
        this.cb.onStatus('このルームは満員または終了しています', 'err');
        return;
      }

      await this.fb.updateDoc(roomRef, {
        guestUid: this.uid,
        p1Build,
        hb1: 1,
        status: 'playing',
        updatedAt: Date.now()
      });

      this.isOnline = true;
      this.myPlayerIdx = 1;
      this.roomCode = code;
      this.remoteActionsCache = Array.isArray(data.actions) ? (data.actions as OnlineAction[]) : [];
      this.matchStarted = false;
      this.opponentLeftHandled = false;

      this.subscribeRoom(code);
    } catch {
      this.cb.onStatus('参加エラーが発生しました', 'err');
    }
  }

  private subscribeRoom(code: string): void {
    if (!this.fb || !this.uid) return;
    if (this.unsubscribe) {
      try {
        this.unsubscribe();
      } catch {
        // ignore
      }
    }

    const roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', code);
    this.unsubscribe = this.fb.onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();

        // Sequence-based heartbeat (immune to clock skew)
        const oppHb = this.myPlayerIdx === 0 ? data.hb1 : data.hb0;
        if (typeof oppHb === 'number' && oppHb > 0 && oppHb !== this.lastOppHbValue) {
          this.lastOppHbValue = oppHb;
          this.lastOppHbLocalMs = Date.now();
        }

        if (
          this.matchStarted &&
          data.leftBy !== null &&
          data.leftBy !== undefined &&
          data.leftBy !== this.myPlayerIdx
        ) {
          this.triggerOpponentLeft('対戦相手がルームから退出しました。');
          return;
        }

        if (Array.isArray(data.actions)) {
          this.remoteActionsCache = data.actions as OnlineAction[];
          this.cb.onRemoteActions(this.remoteActionsCache);
        }

        if (data.status === 'playing' && !this.matchStarted) {
          this.matchStarted = true;
          const b0: BuildId = BUILD_DEFS[data.p0Build as BuildId] ? (data.p0Build as BuildId) : 'power';
          const b1: BuildId = BUILD_DEFS[data.p1Build as BuildId] ? (data.p1Build as BuildId) : 'power';
          const seed = typeof data.seed === 'number' ? data.seed : 123456;
          this.startHeartbeat();
          this.cb.onMatchStart(seed, [b0, b1], Boolean(data.shareMode), this.myPlayerIdx, code);
        }
      },
      () => {
        this.cb.onStatus('通信エラーが発生しました', 'err');
      }
    );
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.myHbSeq = 1;
    this.lastOppHbValue = -1;
    this.lastOppHbLocalMs = Date.now();

    this.hbSendTimer = window.setInterval(() => {
      if (!this.isOnline || !this.fb || !this.uid || !this.roomCode || !this.matchStarted || this.opponentLeftHandled) {
        return;
      }
      this.myHbSeq++;
      const field = this.myPlayerIdx === 0 ? 'hb0' : 'hb1';
      const roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', this.roomCode);
      this.fb.updateDoc(roomRef, { [field]: this.myHbSeq }).catch(() => {});
    }, HB_SEND_INTERVAL_MS);

    this.hbCheckTimer = window.setInterval(() => {
      if (!this.isOnline || !this.matchStarted || this.opponentLeftHandled) return;
      if (Date.now() - this.lastOppHbLocalMs >= HB_TIMEOUT_MS) {
        this.triggerOpponentLeft('対戦相手との通信が9秒以上途絶えたため、切断と判定しました。');
      }
    }, HB_CHECK_INTERVAL_MS);
  }

  public stopHeartbeat(): void {
    if (this.hbSendTimer !== null) {
      window.clearInterval(this.hbSendTimer);
      this.hbSendTimer = null;
    }
    if (this.hbCheckTimer !== null) {
      window.clearInterval(this.hbCheckTimer);
      this.hbCheckTimer = null;
    }
  }

  private triggerOpponentLeft(reason: string): void {
    if (this.opponentLeftHandled) return;
    this.opponentLeftHandled = true;
    this.stopHeartbeat();
    this.cb.onOpponentLeft(reason);
  }

  public async pushAction(action: Omit<OnlineAction, 'seq'>, nextSeq: number): Promise<void> {
    if (!this.isOnline || !this.fb || !this.uid || !this.roomCode || this.sendingAction) return;
    this.sendingAction = true;
    try {
      const fullAction: OnlineAction = { ...action, seq: nextSeq };
      const roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', this.roomCode);
      const updated = [...this.remoteActionsCache.filter((a) => a.seq < nextSeq), fullAction];
      await this.fb.updateDoc(roomRef, { actions: updated, updatedAt: Date.now() });
    } catch {
      // retry via grace fallback if needed
    } finally {
      this.sendingAction = false;
    }
  }

  public notifyLeaveSync(): void {
    if (!this.isOnline || !this.fb || !this.uid || !this.roomCode || !this.matchStarted) return;
    const roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', this.roomCode);
    this.fb
      .updateDoc(roomRef, {
        leftBy: this.myPlayerIdx,
        status: 'abandoned',
        updatedAt: Date.now()
      })
      .catch(() => {});
  }

  public markFinished(): void {
    if (!this.isOnline || this.myPlayerIdx !== 0 || !this.fb || !this.uid || !this.roomCode) return;
    const roomRef = this.fb.doc(this.fb.db, 'artifacts', this.appId, 'public', 'data', 'rooms', this.roomCode);
    this.fb.updateDoc(roomRef, { status: 'finished', updatedAt: Date.now() }).catch(() => {});
  }

  public cleanup(): void {
    this.stopHeartbeat();
    if (this.unsubscribe) {
      try {
        this.unsubscribe();
      } catch {
        // ignore
      }
      this.unsubscribe = null;
    }
    this.isOnline = false;
    this.roomCode = null;
    this.remoteActionsCache = [];
    this.sendingAction = false;
    this.matchStarted = false;
    this.opponentLeftHandled = false;
    this.myHbSeq = 0;
    this.lastOppHbValue = -1;
  }
}
