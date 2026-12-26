import axios from 'axios'
import { getInstance } from './auth'

const url = window.location.protocol + '//' + window.location.host + '/api/'

// How long a fetched events list is reused before it is requested again
const EVENTS_TTL = 10 * 60 * 1000

// Cached events request: { promise, fetchedAt }. Holding the promise lets
// callers share a request that is still in flight.
let eventsCache = null

/**
 * Static API client. Reads JWT from auth store automatically.
 * All methods return promises.
 */
class ServerTalker {

    // Get auth headers from current session
    static _headers() {
        const auth = getInstance()
        return auth && auth.token
            ? { Authorization: 'Bearer ' + auth.token }
            : {}
    }

    // Generic POST helper
    static async post(endpoint, args = {}) {
        const res = await axios.post(url + endpoint, args, {
            headers: this._headers()
        })
        if (res.data.status) return res.data
        throw res.data
    }

    // Generic GET helper
    static async get(endpoint) {
        const res = await axios.get(url + endpoint, {
            headers: this._headers()
        })
        return res.data
    }

    // --- Questions ---

    static async loadFeed(event, topicsNames) {
        const data = await this.post('question/loadFeed', { event, topicsNames })
        return data.question
    }

    static async loadQuestion(questionID) {
        // Easter egg questions
        if (questionID === 'aurora1445') {
            return {"_id":{"$oid":"61a05902d63cbf8eddaf3ed7"},"prompt":"evaluate (A and B) or (A xor B) if A = 1 and B = 0","type":"MultipleChoice","options":["1","0","neither"],"secret":{"correctOptions":[{"$numberInt":"0"}]},"topic":"binary algebra","event":"Cybersecurity","showInFeed":true,"showInLibrary":true}
        }

        const data = await this.post('question/loadQuestion', { questionID })
        return data.question
    }

    static async loadLibrary(event, topicsNames, showHidden = false) {
        const data = await this.post('question/loadLibrary', { event, topicsNames, showHidden })
        return data.questions
    }

    static async submitSolution(solution, questionID) {
        return this.post('question/submitSolution', { solution, questionID })
    }

    static async mockSubmitSolution(question) {
        return this.post('question/mockSubmitSolution', { ...question })
    }

    static async addQuestion(question) {
        return this.post('question/addQuestion', { question })
    }

    static async updateQuestion(questionID, question) {
        return this.post('question/updateQuestion', { questionID, question })
    }

    static async deleteQuestion(questionID) {
        const res = await axios.delete(url + 'question/deleteQuestion/' + questionID, {
            headers: this._headers()
        })
        return res.data
    }

    // --- Permissions ---

    static hasPermission(permission) {
        const auth = getInstance()
        return auth ? auth.hasPermission(permission) : false
    }

    // --- Events ---

    // Served from the cache when possible; pass { fresh: true } to bypass it.
    static async getEvents({ fresh = false } = {}) {
        if (fresh || !eventsCache || Date.now() - eventsCache.fetchedAt > EVENTS_TTL) {
            const entry = { promise: this._fetchEvents(), fetchedAt: Date.now() }
            eventsCache = entry
            // Don't cache failures
            entry.promise.catch(() => {
                if (eventsCache === entry) eventsCache = null
            })
        }
        const events = await eventsCache.promise
        // Pages modify the events they get (e.g. topic.checked), so hand out copies
        return JSON.parse(JSON.stringify(events))
    }

    // Warm the cache ahead of time. Errors are left for getEvents() callers.
    static preloadEvents() {
        this.getEvents().catch(() => {})
    }

    static async _fetchEvents() {
        const data = await this.get('question/getEvents')
        if (!data.events) throw data
        return data.events.sort((a, b) => a.name.localeCompare(b.name))
    }

    static _clearEventsCache() {
        eventsCache = null
    }

    // --- Rankings ---

    static async getRanking(event, period = 'week', at = null) {
        return this.post('question/getRanking', { event, period, at })
    }

    // --- Performance ---

    static async getPerformance() {
        return this.post('question/getPerformance')
    }

    static async getPublicProfile(userID) {
        return this.get('question/publicProfile/' + userID)
    }

    // --- Tests ---

    static async loadTest(testID) {
        return this.post('question/loadTest', { testID })
    }

    static async submitTest(testID, testSolutions) {
        return this.post('question/submitTest', { testID, testSolutions })
    }

    static async addTest(test) {
        return this.post('question/addTest', { test })
    }

    static async getTests(event) {
        return this.post('question/loadTests', { event })
    }

    // --- MADTON ---

    static async MADTON(topic) {
        return this.post('question/MADTON', { topic })
    }

    static async encrypt(plaintext, topic) {
        return this.post('question/encrypt', { plaintext, topic })
    }

    // --- Admin: Events ---

    static async addEvent(name) {
        try {
            return await this.post('question/addEvent', { name, topics: [] })
        } finally {
            this._clearEventsCache()
        }
    }

    static async updateEvent(eventId, name, topics) {
        try {
            const res = await axios.patch(url + 'question/updateEvent/' + eventId, { name, topics }, {
                headers: this._headers()
            })
            return res.data
        } finally {
            this._clearEventsCache()
        }
    }

    static async deleteEvent(eventId) {
        try {
            const res = await axios.delete(url + 'question/deleteEvent/' + eventId, {
                headers: this._headers()
            })
            return res.data
        } finally {
            this._clearEventsCache()
        }
    }

    // --- Admin: Users ---

    static async getUsers() {
        return this.get('auth/admin/users')
    }

    static async updateUserRole(userId, role) {
        const res = await axios.patch(url + 'auth/admin/users/' + userId + '/role', { role }, {
            headers: this._headers()
        })
        return res.data
    }

    static async updateUserPermissions(userId, permissions) {
        const res = await axios.patch(url + 'auth/admin/users/' + userId + '/permissions', { permissions }, {
            headers: this._headers()
        })
        return res.data
    }

    static async deleteUser(userId) {
        const res = await axios.delete(url + 'auth/admin/users/' + userId, {
            headers: this._headers()
        })
        return res.data
    }
}

export default ServerTalker
