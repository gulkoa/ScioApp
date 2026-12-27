import axios from 'axios'
import { getInstance } from './auth'
import { cached, hasCached, invalidate } from './cache'

const url = window.location.protocol + '//' + window.location.host + '/api/'

const MINUTE = 60 * 1000
// Lists that mostly change through this user's own actions, which invalidate them
const LONG_TTL = 10 * MINUTE
// Lists that change whenever anyone solves a question
const SHORT_TTL = MINUTE

// Cached lists affected by event changes / by solving a question.
// Performance stats and the overall ranking only cover events that exist.
const EVENT_GROUPS = ['events', 'performance', 'profile', 'ranking']
const SOLVE_GROUPS = ['library', 'performance', 'profile', 'ranking']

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
        if (res.data.status === false) throw res.data
        return res.data
    }

    // Run a write, then drop the cached lists it affects (even if it failed,
    // since the server may have applied it)
    static async _write(groups, request) {
        try {
            return await request()
        } finally {
            invalidate(...groups)
        }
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
        const args = { event, topicsNames, showHidden }
        const data = await cached('library:' + JSON.stringify(args), LONG_TTL,
            () => this.post('question/loadLibrary', args))
        return data.questions
    }

    static async submitSolution(solution, questionID) {
        return this._write(SOLVE_GROUPS, () =>
            this.post('question/submitSolution', { solution, questionID }))
    }

    static async mockSubmitSolution(question) {
        return this.post('question/mockSubmitSolution', { ...question })
    }

    static async addQuestion(question) {
        return this._write(['library'], () =>
            this.post('question/addQuestion', { question }))
    }

    static async updateQuestion(questionID, question) {
        return this._write(['library'], () =>
            this.post('question/updateQuestion', { questionID, question }))
    }

    static async deleteQuestion(questionID) {
        return this._write(['library'], async () => {
            const res = await axios.delete(url + 'question/deleteQuestion/' + questionID, {
                headers: this._headers()
            })
            return res.data
        })
    }

    // --- Permissions ---

    static hasPermission(permission) {
        const auth = getInstance()
        return auth ? auth.hasPermission(permission) : false
    }

    // --- Events ---

    // Cached; pass { fresh: true } to bypass the cache.
    static async getEvents(options) {
        return cached('events:', LONG_TTL, () => this._fetchEvents(), options)
    }

    // Warm the cache ahead of time. Errors are left for getEvents() callers.
    static preloadEvents() {
        this.getEvents().catch(() => {})
    }

    static async _fetchEvents() {
        const data = await this.get('question/getEvents')
        return data.events.sort((a, b) => a.name.localeCompare(b.name))
    }

    // --- Rankings ---

    static async getRanking(event, period = 'week', at = null) {
        const args = { event, period, at }
        return cached('ranking:' + JSON.stringify(args), SHORT_TTL,
            () => this.post('question/getRanking', args))
    }

    static async getOverallRanking(period = 'week', at = null) {
        const args = { overall: true, period, at }
        return cached('ranking:' + JSON.stringify(args), SHORT_TTL,
            () => this.post('question/getRanking', args))
    }

    // --- Performance ---

    static async getPerformance() {
        return cached('performance:', LONG_TTL,
            () => this.post('question/getPerformance'))
    }

    static async getPublicProfile(userID) {
        return cached('profile:' + userID, SHORT_TTL,
            () => this.get('question/publicProfile/' + userID))
    }

    // --- Tests ---

    static async loadTest(testID) {
        return this.post('question/loadTest', { testID })
    }

    static async submitTest(testID, testSolutions) {
        return this._write(['tests'], () =>
            this.post('question/submitTest', { testID, testSolutions }))
    }

    static async addTest(test) {
        return this._write(['tests'], () =>
            this.post('question/addTest', { test }))
    }

    static async getTests(event) {
        return cached('tests:' + event, LONG_TTL,
            () => this.post('question/loadTests', { event }))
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
        return this._write(EVENT_GROUPS, () =>
            this.post('question/addEvent', { name, topics: [] }))
    }

    static async updateEvent(eventId, name, topics) {
        return this._write(EVENT_GROUPS, async () => {
            const res = await axios.patch(url + 'question/updateEvent/' + eventId, { name, topics }, {
                headers: this._headers()
            })
            return res.data
        })
    }

    static async deleteEvent(eventId) {
        return this._write(EVENT_GROUPS, async () => {
            const res = await axios.delete(url + 'question/deleteEvent/' + eventId, {
                headers: this._headers()
            })
            return res.data
        })
    }

    // --- Admin: Users ---

    // Cached; pass { fresh: true } to bypass the cache.
    static async getUsers(options) {
        return cached('users:', LONG_TTL, () => this.get('auth/admin/users'), options)
    }

    static hasCachedUsers() {
        return hasCached('users:')
    }

    static async updateUserRole(userId, role) {
        return this._write(['users'], async () => {
            const res = await axios.patch(url + 'auth/admin/users/' + userId + '/role', { role }, {
                headers: this._headers()
            })
            return res.data
        })
    }

    static async updateUserPermissions(userId, permissions) {
        return this._write(['users'], async () => {
            const res = await axios.patch(url + 'auth/admin/users/' + userId + '/permissions', { permissions }, {
                headers: this._headers()
            })
            return res.data
        })
    }

    static async deleteUser(userId) {
        return this._write(['users', 'profile', 'ranking'], async () => {
            const res = await axios.delete(url + 'auth/admin/users/' + userId, {
                headers: this._headers()
            })
            return res.data
        })
    }
}

export default ServerTalker
