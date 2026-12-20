import type { DeliberationCandidate, VoteChoice, VoteTotals } from "@beach-theta-tau/contracts";
import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  FieldPath,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { auth } from "@/shared/lib/firebase/auth";
import { db } from "@/shared/lib/firebase/firestore";
import type { ParsedCandidate } from "../lib/candidate-csv";

export async function listCandidates(): Promise<DeliberationCandidate[]> {
  const snapshot = await getDocs(collection(db, "delibs"));
  return snapshot.docs.map((candidateDocument) => ({
    ...(candidateDocument.data() as Omit<DeliberationCandidate, "id">),
    id: candidateDocument.id,
  }));
}

export interface ImportCandidatesResult {
  created: number;
  updated: number;
}

/**
 * Creates or merges candidate profiles in `delibs` (document ID = lowercased email).
 *
 * Safe to re-run: blank values never overwrite existing ones, `events` are unioned
 * with whatever is already stored, and `bidReceived` is never touched. Admin-only
 * (enforced by firestore.rules).
 */
export async function importCandidates(
  candidates: ParsedCandidate[],
  onProgress?: (written: number, total: number) => void,
): Promise<ImportCandidatesResult> {
  const existing = await getDocs(collection(db, "delibs"));
  const existingIds = new Set(existing.docs.map((candidateDocument) => candidateDocument.id));

  let batch = writeBatch(db);
  let operations = 0;
  let written = 0;
  let created = 0;
  let updated = 0;

  const flush = async () => {
    if (!operations) return;
    await batch.commit();
    written += operations;
    onProgress?.(written, candidates.length);
    batch = writeBatch(db);
    operations = 0;
  };

  for (const candidate of candidates) {
    const isNew = !existingIds.has(candidate.id);
    const data: Record<string, unknown> = {};

    // Profiles are sorted/rendered by name, so a brand-new profile always gets one.
    // For an existing profile, a blank name must not clobber the stored one.
    const name = candidate.name || (isNew ? candidate.id.split("@")[0] : "");
    if (name) data.name = name;
    if (candidate.major) data.major = candidate.major;
    if (candidate.gradYear) data.gradYear = candidate.gradYear;
    if (candidate.image) data.image = candidate.image;
    if (candidate.events.length) data.events = arrayUnion(...candidate.events);
    if (isNew) data.bidReceived = false;

    batch.set(doc(db, "delibs", candidate.id), data, { merge: true });
    operations += 1;
    if (isNew) created += 1;
    else updated += 1;

    if (operations >= 400) await flush();
  }
  await flush();

  return { created, updated };
}

export function subscribeActiveCandidateId(
  onChange: (candidateId: string | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  let unsubscribeLegacy: Unsubscribe | null = null;
  const unsubscribeCurrent = onSnapshot(
    doc(db, "selectedDelib", "current"),
    (snapshot) => {
      if (snapshot.exists()) {
        unsubscribeLegacy?.();
        unsubscribeLegacy = null;
        onChange(String(snapshot.data()?.selectedDelib ?? "") || null);
        return;
      }

      if (!unsubscribeLegacy) {
        unsubscribeLegacy = onSnapshot(
          query(collection(db, "selectedDelib"), limit(1)),
          (legacySnapshot) =>
            onChange(String(legacySnapshot.docs[0]?.data().selectedDelib ?? "") || null),
          onError,
        );
      }
    },
    onError,
  );

  return () => {
    unsubscribeCurrent();
    unsubscribeLegacy?.();
  };
}

export async function setActiveCandidate(candidateId: string): Promise<void> {
  await setDoc(
    doc(db, "selectedDelib", "current"),
    { selectedDelib: candidateId },
    { merge: true },
  );
}

// --- Live deliberations session (global on/off switch) ---

/**
 * Subscribes to whether a deliberations session is currently live. Members use
 * this to decide whether to show their "Cast your vote" button; admins use it
 * to toggle the Start/Stop control.
 */
export function subscribeDelibsSession(
  onChange: (active: boolean) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, "delibsSession", "current"),
    (snapshot) => onChange(snapshot.data()?.active === true),
    onError,
  );
}

// Admin-only (enforced by firestore.rules `isAdmin()`): flip the live session on/off.
export async function setDelibsSessionActive(active: boolean): Promise<void> {
  await setDoc(
    doc(db, "delibsSession", "current"),
    { active, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export function subscribeMemberVotes(
  uid: string,
  onChange: (votes: Record<string, VoteChoice>) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, "users", uid),
    (snapshot) => {
      const votes = snapshot.data()?.votes;
      onChange(votes && typeof votes === "object" ? (votes as Record<string, VoteChoice>) : {});
    },
    onError,
  );
}

// Votes are written directly to the user's document in Firestore (users/{uid})
// under the `votes` dictionary: { [candidateId]: VoteChoice }.
export async function castVote(
  candidateId: string,
  vote: VoteChoice | null,
  userId?: string,
): Promise<void> {
  const uid = userId ?? auth.currentUser?.uid;
  if (!uid) {
    throw new Error("You must be logged in to cast a vote.");
  }

  const userRef = doc(db, "users", uid);
  await updateDoc(userRef, new FieldPath("votes", candidateId), vote ?? deleteField());
}

export function subscribeVoteTotals(
  candidateId: string,
  onChange: (totals: VoteTotals) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, "users"),
    (snapshot) => {
      const counts = { yes: 0, no: 0, abstain: 0, total: 0 };
      for (const memberDocument of snapshot.docs) {
        const value = String(memberDocument.data().votes?.[candidateId] ?? "").toLowerCase();
        if (value === "yes" || value === "no" || value === "abstain") {
          counts[value] += 1;
          counts.total += 1;
        }
      }
      const percent = (value: number) =>
        counts.total ? Math.round((value / counts.total) * 100) : 0;
      onChange({
        ...counts,
        yesPercent: percent(counts.yes),
        noPercent: percent(counts.no),
        abstainPercent: percent(counts.abstain),
      });
    },
    onError,
  );
}

export async function setCandidateBidStatus(candidateId: string, bidReceived: boolean) {
  await updateDoc(doc(db, "delibs", candidateId), { bidReceived });
}

function csvField(value: string) {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function candidatesToCsv(candidates: DeliberationCandidate[]): string {
  const rows = [...candidates]
    .sort((left, right) => {
      if (left.bidReceived !== right.bidReceived) return left.bidReceived ? -1 : 1;
      return left.name.localeCompare(right.name);
    })
    .map((candidate) => [
      candidate.name || "Unknown",
      candidate.id,
      candidate.bidReceived ? "Yes" : "No",
    ]);

  return [["Name", "Email", "Bid Received"], ...rows]
    .map((row) => row.map((value) => csvField(String(value))).join(","))
    .join("\n");
}

/**
 * Deletes all deliberation candidates from the `delibs` collection,
 * wipes all cast votes across all user profiles, and resets `selectedDelib` and `delibsSession`.
 */
export async function clearAllDeliberationsData(): Promise<{
  deletedCandidatesCount: number;
  clearedUsersCount: number;
}> {
  const [candidatesSnapshot, usersSnapshot, selectedSnapshot] = await Promise.all([
    getDocs(collection(db, "delibs")),
    getDocs(collection(db, "users")),
    getDocs(collection(db, "selectedDelib")),
  ]);

  let batch = writeBatch(db);
  let operations = 0;

  const commitIfNeeded = async () => {
    if (operations >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      operations = 0;
    }
  };

  // Delete all candidate documents in delibs
  for (const candidateDoc of candidatesSnapshot.docs) {
    batch.delete(candidateDoc.ref);
    operations += 1;
    await commitIfNeeded();
  }

  // Wipe votes on all users who have votes recorded
  let clearedUsersCount = 0;
  for (const userDoc of usersSnapshot.docs) {
    const userData = userDoc.data();
    if (
      userData.votes &&
      typeof userData.votes === "object" &&
      Object.keys(userData.votes as object).length > 0
    ) {
      batch.update(userDoc.ref, { votes: {} });
      clearedUsersCount += 1;
      operations += 1;
      await commitIfNeeded();
    }
  }

  // Delete all selectedDelib documents
  for (const selDoc of selectedSnapshot.docs) {
    batch.delete(selDoc.ref);
    operations += 1;
    await commitIfNeeded();
  }

  // Set delibs session to inactive
  batch.set(
    doc(db, "delibsSession", "current"),
    { active: false, updatedAt: serverTimestamp() },
    { merge: true },
  );
  operations += 1;

  if (operations > 0) {
    await batch.commit();
  }

  return {
    deletedCandidatesCount: candidatesSnapshot.docs.length,
    clearedUsersCount,
  };
}
