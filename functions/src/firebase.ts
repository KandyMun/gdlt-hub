import * as admin from 'firebase-admin'

// The one place that starts the Admin SDK, so every function file can import a
// ready `db` no matter which file is loaded first.
admin.initializeApp()

export const db = admin.firestore()

// The hardcoded super-admin uid — kept in sync with firestore.rules.
export const SUPER_ADMIN_UID = 'iG5pZlJrNYSyU7IONYNnoo3XFYp2'
