const { PLACE_POINTS, aggregateScores, aggregateOverall } = require('./scoring')

// `count` untimed solves, worth 1000 each
const solves = (userID, event, count) =>
    Array.from({ length: count }, () => ({ userID, event, userSolution: {} }))

test('event score includes the speed bonus', () => {
    const [u] = aggregateScores([{ userID: 'a', event: 'X', userSolution: { time: 1000 } }])
    expect(u).toEqual({ userID: 'a', solved: 1, score: 1400, totalTime: 1000 })
})

test('sums place points across events rather than raw scores', () => {
    const result = aggregateOverall([
        ...solves('a', 'X', 50), ...solves('b', 'X', 2),
        ...solves('b', 'Y', 2), ...solves('c', 'Y', 1),
        ...solves('b', 'Z', 1)
    ])
    expect(result.map(u => [u.userID, u.score])).toEqual([['b', 29], ['a', 10], ['c', 9]])
    expect(result[0].solved).toBe(5)
    expect(result[0].placements).toEqual([
        { event: 'Y', place: 1, points: 10 },
        { event: 'Z', place: 1, points: 10 },
        { event: 'X', place: 2, points: 9 }
    ])
})

test('ties within an event share a place and skip the next', () => {
    const result = aggregateOverall([
        ...solves('a', 'X', 2), ...solves('b', 'X', 2), ...solves('c', 'X', 1)
    ])
    expect(result.map(u => u.placements[0].place)).toEqual([1, 1, 3])
    expect(result.map(u => u.score)).toEqual([10, 10, 8])
})

test('places past the end of the table earn nothing', () => {
    const n = PLACE_POINTS.length + 1
    const subs = Array.from({ length: n }, (_, i) => solves('u' + i, 'X', n - i)).flat()
    const result = aggregateOverall(subs)
    expect(result).toHaveLength(n)
    expect(result[n - 1].score).toBe(0)
})

test('overall ties are broken by combined event score', () => {
    const result = aggregateOverall([...solves('a', 'X', 1), ...solves('b', 'Y', 3)])
    expect(result.map(u => u.userID)).toEqual(['b', 'a'])
})

test('no submissions gives an empty leaderboard', () => {
    expect(aggregateOverall([])).toEqual([])
})
