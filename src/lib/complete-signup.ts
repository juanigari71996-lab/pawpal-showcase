// Right after signIn("password", { flow: "signUp" }) the Convex client may not carry the
// new session yet, so calls that need auth are retried for a few seconds.
export async function withAuthRetry<T>(fn: () => Promise<T>, tries = 6): Promise<T> {
  let lastError: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err
      await new Promise((r) => setTimeout(r, 700))
    }
  }
  throw lastError
}

/** Uploads an image to Convex storage and returns its storageId. */
export async function uploadImage(generateUploadUrl: () => Promise<string>, blob: Blob): Promise<string> {
  const uploadUrl = await generateUploadUrl()
  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": blob.type || "image/jpeg" },
    body: blob,
  })
  if (!res.ok) throw new Error("No se pudo subir la foto")
  const { storageId } = (await res.json()) as { storageId: string }
  return storageId
}

export type EmailAccountStatus = "password" | "google" | "none"

/**
 * Asks the backend whether an email already has an account. Gives up after a few
 * seconds (returns "unknown") so a slow connection never blocks signup.
 */
export async function checkEmailAccount(
  query: (email: string) => Promise<EmailAccountStatus>,
  email: string
): Promise<EmailAccountStatus | "unknown"> {
  const timeout = new Promise<"unknown">((r) => setTimeout(() => r("unknown"), 6000))
  try {
    return await Promise.race([query(email.trim()), timeout])
  } catch {
    return "unknown"
  }
}
