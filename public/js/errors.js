/** Error thrown for any failed API call (network problem, HTTP error or bad response). */
export class ApiError extends Error {
  /**
   * @param {number} status  HTTP status, or 0 when the server could not be reached
   * @param {string} code    short machine-readable code from the server
   * @param {string} message text that is safe to show the user
   * @param {Record<string,string>} fields per-field messages for forms
   */
  constructor(status, code, message, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
