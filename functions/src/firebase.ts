import * as admin from 'firebase-admin'
import { setGlobalOptions } from 'firebase-functions/v2'

// The one place that starts the Admin SDK, so every function file can import a
// ready `db` no matter which file is loaded first.
admin.initializeApp()

// At most this many copies of each function run at once, so that a flood of calls can't run
// up a bill. One copy answers up to 80 calls at a time.
setGlobalOptions({ maxInstances: 10 })

export const db = admin.firestore()

// The hardcoded super-admin uid — kept in sync with firestore.rules.
export const SUPER_ADMIN_UID = 'iG5pZlJrNYSyU7IONYNnoo3XFYp2'
