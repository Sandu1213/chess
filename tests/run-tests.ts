import assert from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  claimPracticeWin,
  clearPracticeSessionsForTests,
  createPracticeSession,
  forcePracticeFenForTests,
} from "../src/lib/practice";
import {
  clearPvpStateForTests,
  createRoomForUser,
  forceRoomTurnExpiryForTests,
  getRoomStateForUser,
  joinRoomForUser,
  leaveRoomForUser,
  submitRoomMove,
} from "../src/lib/pvp";
import { clearRateLimitsForTests, consumeRateLimit } from "../src/lib/rate-limit";
import { assertTrustedMutationRequest } from "../src/lib/request-guard";
import {
  __testing as storeTesting,
  createSessionForUser,
  getUserById,
  getUserBySessionId,
  registerUser,
} from "../src/lib/store";
import { createTempDataDir } from "./helpers";

type TestCase = {
  name: string;
  run: () => void | Promise<void>;
};

async function runTest({ name, run }: TestCase) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

const tests: TestCase[] = [
  {
    name: "store backs up a corrupt store file",
    run: () => {
      const cleanup = createTempDataDir();

      try {
        const storePath = storeTesting.getStorePath();
        mkdirSync(dirname(storePath), { recursive: true });
        writeFileSync(storePath, '{"users":', "utf8");

        let didThrow = false;

        try {
          storeTesting.readStore();
        } catch {
          didThrow = true;
        }

        assert.equal(didThrow, true);

        const backupFiles = readdirSync(dirname(storePath)).filter(
          (entry) => entry.startsWith("store.json.corrupt-") && entry.endsWith(".bak"),
        );

        assert.equal(backupFiles.length, 1);
      } finally {
        cleanup();
      }
    },
  },
  {
    name: "server sessions expire and are removed from the store",
    run: () => {
      const cleanup = createTempDataDir();

      try {
        const user = registerUser("session_one", "secret123", "10.0.0.1");
        const session = createSessionForUser(user.id);
        const store = storeTesting.readStore();
        const storedSession = store.sessions.find((entry) => entry.id === session.id);

        assert.ok(storedSession);
        storedSession.expiresAt = new Date(Date.now() - 1000).toISOString();
        storeTesting.writeStore(store);

        assert.equal(getUserBySessionId(session.id), null);
        assert.equal(storeTesting.readStore().sessions.some((entry) => entry.id === session.id), false);
      } finally {
        cleanup();
      }
    },
  },
  {
    name: "server sessions are invalidated when password version changes",
    run: () => {
      const cleanup = createTempDataDir();

      try {
        const user = registerUser("session_two", "secret123", "10.0.0.1");
        const session = createSessionForUser(user.id);
        const store = storeTesting.readStore();
        const storedUser = store.users.find((entry) => entry.id === user.id);

        assert.ok(storedUser);
        storedUser.passwordUpdatedAt = new Date(Date.now() + 1000).toISOString();
        storeTesting.writeStore(store);

        assert.equal(getUserBySessionId(session.id), null);
        assert.equal(storeTesting.readStore().sessions.some((entry) => entry.id === session.id), false);
      } finally {
        cleanup();
      }
    },
  },
  {
    name: "request guard rejects cross-origin mutation requests",
    run: () => {
      const sameOriginRequest = {
        method: "POST",
        headers: new Headers({ origin: "https://knightline.test" }),
        nextUrl: new URL("https://knightline.test/api/game/session"),
      } as never;
      const crossOriginRequest = {
        method: "POST",
        headers: new Headers({ origin: "https://evil.test" }),
        nextUrl: new URL("https://knightline.test/api/game/session"),
      } as never;

      assert.doesNotThrow(() => assertTrustedMutationRequest(sameOriginRequest));
      assert.throws(() => assertTrustedMutationRequest(crossOriginRequest));
    },
  },
  {
    name: "request guard accepts same-origin browser fetch headers without origin",
    run: () => {
      const browserFetchRequest = {
        method: "POST",
        headers: new Headers({ "sec-fetch-site": "same-origin" }),
        nextUrl: new URL("https://knightline.test/api/game/session"),
      } as never;

      assert.doesNotThrow(() => assertTrustedMutationRequest(browserFetchRequest));
    },
  },
  {
    name: "rate limit buckets persist across calls until cleared",
    run: () => {
      const cleanup = createTempDataDir();
      clearRateLimitsForTests();

      try {
        const first = consumeRateLimit({
          bucket: "auth-login",
          key: "10.0.0.1",
          limit: 2,
          windowMs: 60_000,
        });
        const second = consumeRateLimit({
          bucket: "auth-login",
          key: "10.0.0.1",
          limit: 2,
          windowMs: 60_000,
        });
        const third = consumeRateLimit({
          bucket: "auth-login",
          key: "10.0.0.1",
          limit: 2,
          windowMs: 60_000,
        });

        assert.equal(first.allowed, true);
        assert.equal(second.allowed, true);
        assert.equal(third.allowed, false);

        clearRateLimitsForTests();

        const afterClear = consumeRateLimit({
          bucket: "auth-login",
          key: "10.0.0.1",
          limit: 2,
          windowMs: 60_000,
        });

        assert.equal(afterClear.allowed, true);
      } finally {
        clearRateLimitsForTests();
        cleanup();
      }
    },
  },
  {
    name: "practice rewards a verified win only once",
    run: () => {
      const cleanup = createTempDataDir();
      clearPracticeSessionsForTests();

      try {
        const user = registerUser("tester_one", "secret123", "10.0.0.1");
        const session = createPracticeSession("medium", user.id);

        forcePracticeFenForTests(session.id, "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");

        const firstClaim = claimPracticeWin(session.id, user.id, "10.0.0.2");
        const secondClaim = claimPracticeWin(session.id, user.id, "10.0.0.3");

        assert.equal(firstClaim.score, 1);
        assert.equal(secondClaim.score, 1);
        assert.equal(getUserById(user.id)?.score, 1);
      } finally {
        clearPracticeSessionsForTests();
        cleanup();
      }
    },
  },
  {
    name: "practice rejects a different account claiming the reward",
    run: () => {
      const cleanup = createTempDataDir();
      clearPracticeSessionsForTests();

      try {
        const owner = registerUser("owner_one", "secret123", "10.0.0.1");
        const intruder = registerUser("guest_two", "secret123", "10.0.0.2");
        const session = createPracticeSession("medium", owner.id);

        forcePracticeFenForTests(session.id, "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");

        assert.throws(() => claimPracticeWin(session.id, intruder.id, "10.0.0.9"));
        assert.equal(getUserById(owner.id)?.score, 0);
        assert.equal(getUserById(intruder.id)?.score, 0);
      } finally {
        clearPracticeSessionsForTests();
        cleanup();
      }
    },
  },
  {
    name: "pvp rooms keep turn order and move history in sync",
    run: () => {
      const cleanup = createTempDataDir();
      clearPvpStateForTests();

      try {
        const white = registerUser("white_side", "secret123", "10.0.0.1");
        const black = registerUser("black_side", "secret123", "10.0.0.2");
        const room = createRoomForUser(white);

        assert.ok(room);
        joinRoomForUser(room.id, black);

        const whiteViewAfterJoin = getRoomStateForUser(room.id, white.id).room;
        assert.equal(whiteViewAfterJoin?.status, "playing");
        assert.equal(whiteViewAfterJoin?.currentTurn, "white");
        assert.equal(whiteViewAfterJoin?.isYourTurn, true);

        submitRoomMove(room.id, white.id, { from: "e2", to: "e4" });

        const blackView = getRoomStateForUser(room.id, black.id).room;
        assert.equal(blackView?.currentTurn, "black");
        assert.equal(blackView?.isYourTurn, true);
        assert.deepEqual(blackView?.moves.slice(-1), ["e4"]);

        submitRoomMove(room.id, black.id, { from: "e7", to: "e5" });

        const whiteView = getRoomStateForUser(room.id, white.id).room;
        assert.equal(whiteView?.currentTurn, "white");
        assert.deepEqual(whiteView?.moves.slice(-2), ["e4", "e5"]);
      } finally {
        clearPvpStateForTests();
        cleanup();
      }
    },
  },
  {
    name: "leaving an active pvp room awards the opponent",
    run: () => {
      const cleanup = createTempDataDir();
      clearPvpStateForTests();

      try {
        const host = registerUser("host_side", "secret123", "10.0.0.1");
        const guest = registerUser("guest_side", "secret123", "10.0.0.2");
        const room = createRoomForUser(host);

        assert.ok(room);
        joinRoomForUser(room.id, guest);
        leaveRoomForUser(room.id, host.id);

        const guestView = getRoomStateForUser(room.id, guest.id).room;
        assert.equal(guestView?.status, "finished");
        assert.equal(guestView?.winnerId, guest.id);
      } finally {
        clearPvpStateForTests();
        cleanup();
      }
    },
  },
  {
    name: "pvp timeout three times awards the opponent",
    run: () => {
      const cleanup = createTempDataDir();
      clearPvpStateForTests();

      try {
        const white = registerUser("white_clock", "secret123", "10.0.0.1");
        const black = registerUser("black_clock", "secret123", "10.0.0.2");
        const room = createRoomForUser(white);

        assert.ok(room);
        joinRoomForUser(room.id, black);

        for (let index = 0; index < 3; index += 1) {
          forceRoomTurnExpiryForTests(room.id, 60_000 + 1000);
          getRoomStateForUser(room.id, white.id);
        }

        const blackView = getRoomStateForUser(room.id, black.id).room;
        assert.equal(blackView?.status, "finished");
        assert.equal(blackView?.winnerId, black.id);
        assert.equal(blackView?.endReason?.includes("连续超时 3 次"), true);
      } finally {
        clearPvpStateForTests();
        cleanup();
      }
    },
  },
  {
    name: "pvp move resets consecutive timeout strikes",
    run: () => {
      const cleanup = createTempDataDir();
      clearPvpStateForTests();

      try {
        const white = registerUser("white_reset", "secret123", "10.0.0.1");
        const black = registerUser("black_reset", "secret123", "10.0.0.2");
        const room = createRoomForUser(white);

        assert.ok(room);
        joinRoomForUser(room.id, black);
        forceRoomTurnExpiryForTests(room.id, 60_000 + 1000);

        const whiteAfterTimeout = getRoomStateForUser(room.id, white.id).room;
        assert.equal(whiteAfterTimeout?.yourTimeoutStrikes, 1);

        submitRoomMove(room.id, white.id, { from: "e2", to: "e4" });

        const blackAfterMove = getRoomStateForUser(room.id, black.id).room;
        assert.equal(blackAfterMove?.opponentTimeoutStrikes, 0);
      } finally {
        clearPvpStateForTests();
        cleanup();
      }
    },
  },
];

async function main() {
  for (const testCase of tests) {
    await runTest(testCase);
  }

  if (process.exitCode && process.exitCode !== 0) {
    process.exit(process.exitCode);
  }
}

void main();
