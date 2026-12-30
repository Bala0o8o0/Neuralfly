type PendingApproval = {
  resolve: (approved: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
};

const globalStore = globalThis as unknown as {
  __nfApprovals?: Map<string, PendingApproval>;
};

function approvals(): Map<string, PendingApproval> {
  if (!globalStore.__nfApprovals) {
    globalStore.__nfApprovals = new Map();
  }
  return globalStore.__nfApprovals;
}

/** Wait for the user to approve or skip an action tool. Times out as skipped. */
export function waitForApproval(
  approvalId: string,
  timeoutMs = 120_000
): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      approvals().delete(approvalId);
      resolve(false);
    }, timeoutMs);
    approvals().set(approvalId, {
      resolve: (approved) => {
        clearTimeout(timer);
        resolve(approved);
      },
      timer,
    });
  });
}

/** Resolve a waiting approval request. Returns true if a request was found. */
export function resolveApproval(
  approvalId: string,
  approved: boolean
): boolean {
  const pending = approvals().get(approvalId);
  if (!pending) return false;
  clearTimeout(pending.timer);
  approvals().delete(approvalId);
  pending.resolve(approved);
  return true;
}
