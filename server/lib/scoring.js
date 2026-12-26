// Points awarded for each place in an event on the overall leaderboard:
// 1st place gets the first value, 2nd the second, and so on.
// Places beyond the end of the list earn nothing.
const PLACE_POINTS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

// Aggregate correct submissions into a sorted scores array
function aggregateScores(submissions) {
    const userMap = {}
    for (const sub of submissions) {
        if (!userMap[sub.userID]) {
            userMap[sub.userID] = { userID: sub.userID, solved: 0, score: 0, totalTime: 0 }
        }
        const u = userMap[sub.userID]
        u.solved++
        const solveTime = sub.userSolution?.time || 0
        u.totalTime += solveTime
        const speedBonus = solveTime > 0 ? Math.max(0, 500 - solveTime / 10) : 0
        u.score += 1000 + Math.round(speedBonus)
    }
    return Object.values(userMap).sort((a, b) => b.score - a.score)
}

// Rank users within each event, award points by place, and sum across events.
// `score` is the total of place points. Users tied in an event share the same
// place and points, and the following place is skipped (1, 1, 3).
// Overall ties are broken by number of 1st places, then combined event score.
function aggregateOverall(submissions) {
    const byEvent = new Map()
    for (const sub of submissions) {
        if (!byEvent.has(sub.event)) byEvent.set(sub.event, [])
        byEvent.get(sub.event).push(sub)
    }

    const userMap = {}
    for (const [event, subs] of byEvent) {
        let place = 0
        let previousScore = null
        aggregateScores(subs).forEach((entry, index) => {
            if (entry.score !== previousScore) place = index + 1
            previousScore = entry.score

            if (!userMap[entry.userID]) {
                userMap[entry.userID] = {
                    userID: entry.userID, solved: 0, score: 0, totalTime: 0,
                    wins: 0, eventScore: 0, placements: []
                }
            }
            const u = userMap[entry.userID]
            const points = PLACE_POINTS[place - 1] || 0
            u.solved += entry.solved
            u.totalTime += entry.totalTime
            u.eventScore += entry.score
            u.score += points
            if (place === 1) u.wins++
            u.placements.push({ event, place, points })
        })
    }

    const users = Object.values(userMap)
    users.forEach(u => u.placements.sort((a, b) => a.place - b.place || a.event.localeCompare(b.event)))
    return users.sort((a, b) => b.score - a.score || b.wins - a.wins || b.eventScore - a.eventScore)
}

module.exports = { PLACE_POINTS, aggregateScores, aggregateOverall }
