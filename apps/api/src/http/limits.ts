/** Upload cap from MAX_FILE_SIZE_MB (default 50). Read per request so a test can set it. */
export function maxUploadBytes(): number {
  return (parseInt(process.env.MAX_FILE_SIZE_MB ?? "50", 10) || 50) * 1024 * 1024;
}
