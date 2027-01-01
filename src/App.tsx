import { useEffect, useMemo, useRef, useState } from 'react'
import questionData from './data/questions.json'
import './style.css'

type Question = (typeof questionData.questions)[number]
type Team = { name: string; score: number }
type QuestionType = 'main' | 'optional' | 'steal'
type Screen = 'question' | 'wheel' | 'optionalIntro' | 'stealIntro' | 'roundSummary' | 'finished'

type Game = {
  schema: 1
  teams: [Team, Team]
  round: number
  roundPoints: [number, number]
  mainStep: number
  optionalStep: number
  usedQuestionIds: string[]
  wheelResults: [number | null, number | null]
  screen: Screen
  questionType: QuestionType | null
  currentQuestionId: string | null
  currentTeam: number
  stealTarget: number | null
  answerState: 'correct' | 'wrong' | null
  selectedAnswer: string | null
  answerPoints: number
  optionalBonus: number
  transferAmount: number
  lastWheelResult: { teamIndex: number; value: number } | null
}

const STORAGE_KEY = 'trivia-familiar-game-v1'
const questions = questionData.questions as Question[]
const questionById = new Map(questions.map((question) => [question.id, question]))
const categoryById = new Map(questionData.categories.map((category) => [category.id, category.name]))
const LETTERS = ['A', 'B', 'C', 'D']

function isNumberPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number' && Number.isFinite(item))
}

function isWheelResultPair(value: unknown): value is [number | null, number | null] {
  return Array.isArray(value)
    && value.length === 2
    && value.every((item) => item === null || (typeof item === 'number' && Number.isFinite(item)))
}

function isGame(value: unknown): value is Game {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  const screens: Screen[] = ['question', 'wheel', 'optionalIntro', 'stealIntro', 'roundSummary', 'finished']
  const types: QuestionType[] = ['main', 'optional', 'steal']
  const teams = candidate.teams

  return candidate.schema === 1
    && Array.isArray(teams)
    && teams.length === 2
    && teams.every((team) => team && typeof team === 'object'
      && typeof (team as Record<string, unknown>).name === 'string'
      && typeof (team as Record<string, unknown>).score === 'number')
    && typeof candidate.round === 'number'
    && candidate.round >= 1
    && candidate.round <= 3
    && isNumberPair(candidate.roundPoints)
    && isWheelResultPair(candidate.wheelResults)
    && Array.isArray(candidate.usedQuestionIds)
    && candidate.usedQuestionIds.every((id) => typeof id === 'string')
    && screens.includes(candidate.screen as Screen)
    && (candidate.questionType === null || types.includes(candidate.questionType as QuestionType))
    && (candidate.currentQuestionId === null
      || (typeof candidate.currentQuestionId === 'string' && questionById.has(candidate.currentQuestionId)))
    && typeof candidate.mainStep === 'number'
    && typeof candidate.optionalStep === 'number'
    && typeof candidate.currentTeam === 'number'
    && (candidate.stealTarget === null || typeof candidate.stealTarget === 'number')
    && (candidate.answerState === null || candidate.answerState === 'correct' || candidate.answerState === 'wrong')
    && (candidate.selectedAnswer === null || typeof candidate.selectedAnswer === 'string')
    && typeof candidate.answerPoints === 'number'
    && typeof candidate.optionalBonus === 'number'
    && typeof candidate.transferAmount === 'number'
    && (candidate.lastWheelResult === null || typeof candidate.lastWheelResult === 'object')
}

function getSavedGame(): Game | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return null
    const parsed: unknown = JSON.parse(saved)
    if (isGame(parsed)) return parsed
    console.error('La partida guardada no tiene un formato válido; se iniciará una partida nueva.')
    localStorage.removeItem(STORAGE_KEY)
  } catch (error) {
    console.error('No se pudo recuperar la partida guardada.', error)
  }
  return null
}

function firstTeamOfRound(round: number) {
  return (round - 1) % 2
}

function teamForMainStep(round: number, step: number) {
  return (firstTeamOfRound(round) + step) % 2
}

function questionDifficulty(game: Game, teamIndex: number) {
  const difference = game.teams[teamIndex].score - game.teams[1 - teamIndex].score
  const adjustment = difference >= 3 ? 1 : difference <= -3 ? -1 : 0
  return Math.max(1, Math.min(3, game.round + adjustment))
}

function selectQuestion(game: Game, teamIndex: number) {
  const used = new Set(game.usedQuestionIds)
  const difficulty = questionDifficulty(game, teamIndex)
  let candidates = questions.filter((question) => question.difficulty === difficulty && !used.has(question.id))

  if (candidates.length === 0) {
    candidates = questions
      .filter((question) => !used.has(question.id))
      .sort((a, b) => Math.abs(a.difficulty - difficulty) - Math.abs(b.difficulty - difficulty))
    const nearestDifficulty = candidates[0]?.difficulty
    candidates = candidates.filter((question) => question.difficulty === nearestDifficulty)
  }

  if (candidates.length === 0) {
    throw new Error('No quedan preguntas disponibles para esta partida.')
  }

  const categoryCounts = new Map<string, number>()
  for (const id of game.usedQuestionIds) {
    const usedQuestion = questionById.get(id)
    if (usedQuestion) categoryCounts.set(usedQuestion.category, (categoryCounts.get(usedQuestion.category) ?? 0) + 1)
  }
  const eligibleCategories = [...new Set(candidates.map((question) => question.category))]
  const leastUsedCount = Math.min(...eligibleCategories.map((category) => categoryCounts.get(category) ?? 0))
  const leastUsedCategories = eligibleCategories.filter((category) => (categoryCounts.get(category) ?? 0) === leastUsedCount)
  const category = leastUsedCategories[Math.floor(Math.random() * leastUsedCategories.length)]
  const categoryQuestions = candidates.filter((question) => question.category === category)
  return categoryQuestions[Math.floor(Math.random() * categoryQuestions.length)]
}

function startQuestion(game: Game, type: QuestionType, teamIndex: number, stealTarget: number | null = null): Game {
  const question = selectQuestion(game, teamIndex)
  return {
    ...game,
    screen: 'question',
    questionType: type,
    currentQuestionId: question.id,
    currentTeam: teamIndex,
    stealTarget,
    usedQuestionIds: [...game.usedQuestionIds, question.id],
    answerState: null,
    selectedAnswer: null,
    answerPoints: 0,
    optionalBonus: 0,
    transferAmount: 0,
    lastWheelResult: null,
  }
}

function prepareMainQuestion(game: Game, step: number): Game {
  if (step >= 4) {
    const teamIndex = firstTeamOfRound(game.round)
    return {
      ...game,
      mainStep: 4,
      screen: 'optionalIntro',
      questionType: null,
      currentQuestionId: null,
      currentTeam: teamIndex,
      optionalStep: 0,
      answerState: null,
      selectedAnswer: null,
      lastWheelResult: null,
    }
  }

  const teamIndex = teamForMainStep(game.round, step)
  const next = { ...game, mainStep: step, currentTeam: teamIndex }
  if (game.round === 3 && game.wheelResults[teamIndex] === null) {
    return {
      ...next,
      screen: 'wheel',
      questionType: null,
      currentQuestionId: null,
      answerState: null,
      selectedAnswer: null,
      lastWheelResult: null,
    }
  }
  return startQuestion(next, 'main', teamIndex)
}

function makeGame(names: [string, string]): Game {
  const base: Game = {
    schema: 1,
    teams: [{ name: names[0], score: 0 }, { name: names[1], score: 0 }],
    round: 1,
    roundPoints: [0, 0],
    mainStep: 0,
    optionalStep: 0,
    usedQuestionIds: [],
    wheelResults: [null, null],
    screen: 'question',
    questionType: 'main',
    currentQuestionId: null,
    currentTeam: 0,
    stealTarget: null,
    answerState: null,
    selectedAnswer: null,
    answerPoints: 0,
    optionalBonus: 0,
    transferAmount: 0,
    lastWheelResult: null,
  }
  return prepareMainQuestion(base, 0)
}

function getWheelOptions(game: Game, teamIndex: number) {
  const ownScore = game.teams[teamIndex].score
  const otherScore = game.teams[1 - teamIndex].score
  if (ownScore > otherScore) return [-2, -1, -1, 0, 0, 0, 1, 1]
  if (ownScore < otherScore) return [-1, 0, 0, 1, 1, 1, 1, 2]
  return [-1, -1, 0, 0, 1, 1, 1, 2]
}

function nextOptional(game: Game, step: number): Game {
  if (step >= 2) {
    return {
      ...game,
      screen: game.round === 3 ? 'finished' : 'roundSummary',
      questionType: null,
      currentQuestionId: null,
      lastWheelResult: null,
    }
  }
  return {
    ...game,
    screen: 'optionalIntro',
    questionType: null,
    currentQuestionId: null,
    optionalStep: step,
    currentTeam: (firstTeamOfRound(game.round) + step) % 2,
    stealTarget: null,
    answerState: null,
    selectedAnswer: null,
    lastWheelResult: null,
  }
}

function pointsLabel(points: number) {
  return `${points} ${points === 1 ? 'punto' : 'puntos'}`
}

function resolveAnswer(game: Game, question: Question, answer: string | null): Game {
  const correct = answer === question.answer
  const updated: Game = {
    ...game,
    teams: game.teams.map((team) => ({ ...team })) as [Team, Team],
    roundPoints: [...game.roundPoints] as [number, number],
    answerState: correct ? 'correct' : 'wrong',
    selectedAnswer: answer,
    answerPoints: 0,
    optionalBonus: 0,
    transferAmount: 0,
  }

  if (correct && game.questionType === 'main') {
    const points = question.difficulty
    updated.teams[game.currentTeam].score += points
    updated.roundPoints[game.currentTeam] += points
    updated.answerPoints = points
  } else if (correct && game.questionType === 'optional') {
    const bonus = updated.roundPoints[game.currentTeam] === 0 ? 2 : updated.roundPoints[game.currentTeam]
    updated.teams[game.currentTeam].score += bonus
    updated.roundPoints[game.currentTeam] += bonus
    updated.answerPoints = bonus
    updated.optionalBonus = bonus
  } else if (correct && game.questionType === 'steal' && game.stealTarget !== null) {
    const target = game.stealTarget
    const transfer = updated.roundPoints[target]
    updated.teams[game.currentTeam].score += transfer
    updated.roundPoints[game.currentTeam] += transfer
    updated.teams[target].score -= transfer
    updated.roundPoints[target] = 0
    updated.answerPoints = transfer
    updated.transferAmount = transfer
  }

  return updated
}

function App() {
  const [game, setGame] = useState<Game | null>(getSavedGame)
  const [names, setNames] = useState<[string, string]>(() => (
    game ? [game.teams[0].name, game.teams[1].name] : ['Equipo Sol', 'Equipo Luna']
  ))
  const [storageWarning, setStorageWarning] = useState('')
  const [showNewGameConfirm, setShowNewGameConfirm] = useState(false)
  const [wheelAngle, setWheelAngle] = useState(0)
  const [wheelSpinning, setWheelSpinning] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(60)
  const spinTimeout = useRef<number | null>(null)

  useEffect(() => {
    if (!game || game.screen !== 'question' || !game.currentQuestionId) {
      setSecondsLeft(60)
      return
    }
    if (game.answerState !== null) return

    const questionId = game.currentQuestionId
    const deadline = Date.now() + 60_000
    setSecondsLeft(60)
    const interval = window.setInterval(() => {
      const remaining = Math.min(60, Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
      setSecondsLeft((previous) => previous === remaining ? previous : remaining)
      if (remaining === 0) {
        window.clearInterval(interval)
        setGame((previous) => {
          if (!previous || previous.screen !== 'question' || previous.currentQuestionId !== questionId || previous.answerState !== null) {
            return previous
          }
          const question = questionById.get(questionId)
          return question ? resolveAnswer(previous, question, null) : previous
        })
      }
    }, 200)

    return () => window.clearInterval(interval)
  }, [game?.screen, game?.currentQuestionId, game?.answerState])

  useEffect(() => {
    if (!game) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(game))
      setStorageWarning('')
    } catch (error) {
      console.error('No se pudo guardar la partida en este dispositivo.', error)
      setStorageWarning('No se pudo guardar esta partida automáticamente. No cierres esta pestaña.')
    }
  }, [game])

  useEffect(() => () => {
    if (spinTimeout.current !== null) window.clearTimeout(spinTimeout.current)
  }, [])

  const currentQuestion = game?.currentQuestionId ? questionById.get(game.currentQuestionId) ?? null : null
  const wheelOptions = useMemo(
    () => game?.screen === 'wheel' ? getWheelOptions(game, game.currentTeam) : [],
    [game],
  )

  function answerQuestion(answer: string | null) {
    if (!game || !currentQuestion || game.screen !== 'question' || game.answerState !== null) return
    setGame(resolveAnswer(game, currentQuestion, answer))
  }

  function continueAfterQuestion() {
    if (!game || game.screen !== 'question' || game.answerState === null) return
    if (game.questionType === 'main') {
      setGame(prepareMainQuestion(game, game.mainStep + 1))
      return
    }
    if (game.questionType === 'optional' && game.answerState === 'wrong') {
      setGame({
        ...game,
        screen: 'stealIntro',
        questionType: null,
        currentQuestionId: null,
        currentTeam: 1 - game.currentTeam,
        stealTarget: game.currentTeam,
        lastWheelResult: null,
      })
      return
    }
    if (game.questionType === 'steal') {
      setGame(nextOptional(game, game.optionalStep + 1))
      return
    }
    setGame(nextOptional(game, game.optionalStep + 1))
  }

  function skipOptional() {
    if (game?.screen === 'optionalIntro') setGame(nextOptional(game, game.optionalStep + 1))
  }

  function startOptional() {
    if (game?.screen === 'optionalIntro') setGame(startQuestion(game, 'optional', game.currentTeam))
  }

  function startSteal() {
    if (game?.screen === 'stealIntro' && game.stealTarget !== null) {
      setGame(startQuestion(game, 'steal', game.currentTeam, game.stealTarget))
    }
  }

  function skipSteal() {
    if (game?.screen === 'stealIntro') setGame(nextOptional(game, game.optionalStep + 1))
  }

  function spinWheel() {
    if (!game || game.screen !== 'wheel' || wheelSpinning) return
    const options = getWheelOptions(game, game.currentTeam)
    const selectedIndex = Math.floor(Math.random() * options.length)
    const value = options[selectedIndex]
    const currentAngle = ((wheelAngle % 360) + 360) % 360
    const targetAngle = 360 - ((selectedIndex * 45 + 22.5 + currentAngle) % 360)
    setWheelAngle(wheelAngle + 360 * 5 + targetAngle)
    setWheelSpinning(true)
    spinTimeout.current = window.setTimeout(() => {
      setGame((previous) => {
        if (!previous || previous.screen !== 'wheel') return previous
        const teamIndex = previous.currentTeam
        const actualChange = Math.max(-previous.teams[teamIndex].score, value)
        const updated: Game = {
          ...previous,
          teams: previous.teams.map((team, index) => index === teamIndex
            ? { ...team, score: team.score + actualChange }
            : team) as [Team, Team],
          roundPoints: [...previous.roundPoints] as [number, number],
          wheelResults: [...previous.wheelResults] as [number | null, number | null],
          lastWheelResult: { teamIndex, value: actualChange },
        }
        updated.roundPoints[teamIndex] = Math.max(0, updated.roundPoints[teamIndex] + actualChange)
        updated.wheelResults[teamIndex] = actualChange
        const next = startQuestion(updated, 'main', teamIndex)
        return { ...next, lastWheelResult: updated.lastWheelResult }
      })
      setWheelSpinning(false)
      spinTimeout.current = null
    }, 2200)
  }

  function startNextRound() {
    if (!game || game.screen !== 'roundSummary') return
    const nextRound = game.round + 1
    const nextGame: Game = {
      ...game,
      round: nextRound,
      roundPoints: [0, 0],
      mainStep: 0,
      optionalStep: 0,
      wheelResults: [null, null],
      questionType: null,
      currentQuestionId: null,
      answerState: null,
      selectedAnswer: null,
      lastWheelResult: null,
    }
    setGame(prepareMainQuestion(nextGame, 0))
  }

  function startNewGame() {
    if (!game) return
    setNames([game.teams[0].name, game.teams[1].name])
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch (error) {
      console.error('No se pudo borrar la partida guardada.', error)
      setStorageWarning('No se pudo borrar la partida anterior de este dispositivo.')
    }
    setGame(null)
    setShowNewGameConfirm(false)
  }

  const activeTeam = game?.teams[game.currentTeam]
  const activeQuestion = currentQuestion
  const totalScore = game ? game.teams[0].score + game.teams[1].score : 0
  const timerValue = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
  const mainQuestionsCompleted = game
    ? Math.min(game.mainStep + (game.answerState !== null && game.questionType === 'main' ? 1 : 0), 4)
    : 0
  const optionalLabel = game?.questionType === 'optional'
    ? 'Pregunta opcional: duplica los puntos de su ronda'
    : game?.questionType === 'steal'
      ? 'Pregunta de robo: puedes llevarte los puntos de la ronda rival'
      : 'Pregunta de ronda'

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Trivia familiar, inicio" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark" aria-hidden="true">✦</span>
          <span>TRIVIA <strong>FAMILIAR</strong></span>
        </a>
        {game && (
          <>
            <div className="total-score" aria-label={`Puntaje general combinado: ${totalScore} puntos`}>
              <span>PUNTAJE GENERAL</span>
              <strong>{totalScore}<small> pts</small></strong>
            </div>
            <button className="quiet-button" type="button" onClick={() => setShowNewGameConfirm(true)}>
              <span aria-hidden="true">↻</span> Nueva partida
            </button>
          </>
        )}
      </header>

      {storageWarning && <p className="storage-warning" role="status">{storageWarning}</p>}

      {!game ? (
        <main className="setup-page">
          <div className="hero-copy">
            <span className="eyebrow"><span aria-hidden="true">✦</span> ¡Que empiece la diversión!</span>
            <h1>Una familia,<br /><span>dos equipos</span></h1>
            <p>Reúnanse alrededor de la pantalla. Las preguntas, la emoción y las sorpresas corren por nuestra cuenta.</p>
          </div>

          <section className="setup-card" aria-labelledby="team-setup-title">
            <div className="card-heading">
              <span className="heading-icon" aria-hidden="true">👋</span>
              <div>
                <h2 id="team-setup-title">¿Quiénes van a jugar?</h2>
                <p>Elijan un nombre para cada equipo.</p>
              </div>
            </div>
            <div className="team-fields">
              {names.map((name, index) => (
                <label className={`team-field team-field-${index + 1}`} key={index}>
                  <span><i aria-hidden="true" /> Equipo {index + 1}</span>
                  <input
                    maxLength={24}
                    value={name}
                    onChange={(event) => {
                      const next: [string, string] = [...names]
                      next[index] = event.target.value
                      setNames(next)
                    }}
                    aria-label={`Nombre del equipo ${index + 1}`}
                  />
                </label>
              ))}
            </div>
            <button
              className="primary-button start-button"
              type="button"
              disabled={names.some((name) => !name.trim())}
              onClick={() => setGame(makeGame([names[0].trim(), names[1].trim()]))}
            >
              Empezar a jugar <span aria-hidden="true">→</span>
            </button>
            <p className="privacy-note"><span aria-hidden="true">🔒</span> La partida se guarda aquí, en este dispositivo.</p>
          </section>

          <section className="how-to-play" aria-label="Resumen de las reglas">
            <div className="how-to-title"><span aria-hidden="true">💡</span><strong>Así se juega</strong></div>
            <div className="rule-list">
              <p><b>3 rondas</b><span>Preguntas alternadas y cada vez más retadoras.</span></p>
              <p><b>¡A duplicar!</b><span>La pregunta opcional duplica los puntos de la ronda.</span></p>
              <p><b>Una oportunidad más</b><span>Si fallan la opcional, el otro equipo puede robar.</span></p>
              <p><b>Ruleta sorpresa</b><span>En la última ronda, la suerte ayuda a emparejar el juego.</span></p>
            </div>
          </section>
          <footer className="page-footer">Hecho para compartir buenos momentos <span aria-hidden="true">♥</span></footer>
        </main>
      ) : (
        <main className="game-page">
          <section className="scoreboard" aria-label="Marcador">
            {game.teams.map((team, index) => (
              <div className={`score-card team-card-${index + 1} ${game.screen !== 'finished' && game.currentTeam === index ? 'is-active' : ''}`} key={index}>
                <div className="score-team-name"><i aria-hidden="true" />{team.name}</div>
                <div className="score-value" aria-label={pointsLabel(team.score)}>{team.score}<span>pts</span></div>
                {game.screen !== 'finished' && game.screen !== 'roundSummary' && game.currentTeam === index && (
                  <span className="turn-pill"><span aria-hidden="true">●</span> Es su turno</span>
                )}
              </div>
            ))}
            <div className="round-card">
              <span>RONDA</span>
              <strong>{game.round}<small> / 3</small></strong>
              <div className="round-dots" aria-label={`Ronda ${game.round} de 3`}>
                {[1, 2, 3].map((round) => <i className={round <= game.round ? 'is-filled' : ''} key={round} />)}
              </div>
            </div>
          </section>

          <div className="turn-banner" aria-live="polite">
            <span className="turn-star" aria-hidden="true">✦</span>
            <p>
              <span>{game.screen === 'roundSummary' ? 'RONDA COMPLETADA' : game.screen === 'finished' ? 'PARTIDA FINALIZADA' : 'EN TURNO'}</span>
              <strong>{game.screen === 'roundSummary' ? `Ronda ${game.round}` : game.screen === 'finished' ? 'Marcador final' : activeTeam?.name}</strong>
            </p>
            {game.screen === 'question' && game.questionType === 'main' && (
              <span className="progress-pill">Pregunta {Math.min(game.mainStep + 1, 4)} de 4</span>
            )}
          </div>

          {game.screen === 'question' && activeQuestion && (
            <section className="question-card" aria-labelledby="question-title">
              <div className="question-meta">
                <span className="category-chip"><span aria-hidden="true">✦</span>{categoryById.get(activeQuestion.category) ?? activeQuestion.category}</span>
                <div className="question-meta-right">
                  <span className="difficulty-chip">Nivel {activeQuestion.difficulty} · {pointsLabel(activeQuestion.difficulty)}</span>
                  <span
                    className={`timer-chip ${secondsLeft <= 10 && game.answerState === null ? 'timer-urgent' : ''} ${game.answerState !== null ? 'timer-paused' : ''}`}
                    role="timer"
                    aria-label={`Tiempo restante: ${Math.floor(secondsLeft / 60)} minutos y ${secondsLeft % 60} segundos`}
                  >
                    <span aria-hidden="true">⏱</span><strong>{timerValue}</strong>
                  </span>
                </div>
              </div>
              <p className={`question-type type-${game.questionType}`}>{optionalLabel}</p>
              {game.lastWheelResult && (
                <div className={`wheel-notice ${game.lastWheelResult.value < 0 ? 'is-negative' : game.lastWheelResult.value > 0 ? 'is-positive' : 'is-neutral'}`} role="status">
                  Ruleta: {game.lastWheelResult.value === 0
                    ? 'sin cambio'
                    : `${game.lastWheelResult.value > 0 ? '+' : ''}${game.lastWheelResult.value} ${pointsLabel(Math.abs(game.lastWheelResult.value))}`}
                </div>
              )}
              <h1 id="question-title">{activeQuestion.question}</h1>
              <p className="answer-instruction">Pónganse de acuerdo y elijan una respuesta:</p>
              <div className="answer-grid">
                {activeQuestion.options.map((option, index) => {
                  const isCorrectAnswer = game.answerState !== null && option === activeQuestion.answer
                  const isWrongChoice = game.answerState === 'wrong' && option === game.selectedAnswer
                  return (
                    <button
                      className={`answer-button ${isCorrectAnswer ? 'is-correct' : ''} ${isWrongChoice ? 'is-wrong' : ''}`}
                      type="button"
                      key={option}
                      disabled={game.answerState !== null}
                      onClick={() => answerQuestion(option)}
                    >
                      <span className="answer-letter">{LETTERS[index]}</span>
                      <span>{option}</span>
                      {isCorrectAnswer && <span className="answer-check" aria-label="Respuesta correcta">✓</span>}
                      {isWrongChoice && <span className="answer-check" aria-label="Respuesta elegida">×</span>}
                    </button>
                  )
                })}
              </div>
              {game.answerState && (
                <div className={`answer-feedback ${game.answerState === 'correct' ? 'feedback-correct' : 'feedback-wrong'}`} role="status" aria-live="polite">
                  <strong>{game.answerState === 'correct' ? '¡Muy bien!' : game.selectedAnswer === null ? '¡Se acabó el tiempo!' : '¡Casi! No pasa nada.'}</strong>
                  {game.selectedAnswer === null && <p>El tiempo terminó. Cuenta como una respuesta incorrecta.</p>}
                  <p>{activeQuestion.explanation}</p>
                  {game.questionType === 'optional' && game.answerState === 'correct' && (
                    <p className="feedback-points">¡Se suman {pointsLabel(game.optionalBonus)} extra!</p>
                  )}
                  {game.questionType === 'steal' && game.answerState === 'correct' && (
                    <p className="feedback-points">¡Se llevan {pointsLabel(game.transferAmount)} del equipo rival!</p>
                  )}
                  {game.questionType === 'main' && game.answerState === 'correct' && (
                    <p className="feedback-points">+{pointsLabel(game.answerPoints)}</p>
                  )}
                  {game.questionType === 'optional' && game.answerState === 'wrong' && (
                    <p className="feedback-points">El otro equipo tendrá una oportunidad de robo.</p>
                  )}
                  <button className="primary-button continue-button" type="button" onClick={continueAfterQuestion}>
                    {game.questionType === 'optional' && game.answerState === 'wrong' ? 'Ver oportunidad de robo' : 'Continuar'}
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              )}
              <p className="question-counter">Ronda {game.round} · {mainQuestionsCompleted} de 4 preguntas principales respondidas</p>
            </section>
          )}

          {game.screen === 'wheel' && (
            <section className="interstitial-card wheel-card">
              <span className="interstitial-icon" aria-hidden="true">🎡</span>
              <p className="eyebrow">Ronda final · ¡momento de suerte!</p>
              <h1>La ruleta de {activeTeam?.name}</h1>
              <p className="interstitial-copy">
                {game.teams[game.currentTeam].score === game.teams[1 - game.currentTeam].score
                  ? 'Los dos equipos tienen el mismo puntaje: la ruleta está equilibrada.'
                  : game.teams[game.currentTeam].score < game.teams[1 - game.currentTeam].score
                    ? '¡El equipo que va detrás tiene más casillas positivas!'
                    : 'Como van ganando, hay más casillas negativas. ¡Todavía pueden remontar!'}
              </p>
              <div className="wheel-wrap">
                <span className="wheel-pointer" aria-hidden="true">▼</span>
                <div
                  className={`wheel ${wheelSpinning ? 'is-spinning' : ''}`}
                  style={{
                    transform: `rotate(${wheelAngle}deg)`,
                    background: `conic-gradient(${wheelOptions.map((value, index) => {
                      const color = value > 0 ? '#f5cb4d' : value < 0 ? '#f28c83' : '#91c8e8'
                      return `${color} ${index * 45}deg ${(index + 1) * 45}deg`
                    }).join(', ')})`,
                  }}
                  aria-hidden="true"
                >
                  {wheelOptions.map((value, index) => (
                    <span className="wheel-label" style={{ '--wheel-index': index } as React.CSSProperties} key={`${value}-${index}`}>
                      {value > 0 ? `+${value}` : value}
                    </span>
                  ))}
                  <span className="wheel-hub">✦</span>
                </div>
              </div>
              <div className="wheel-legend">
                <span><i className="legend-positive" /> Gana puntos</span>
                <span><i className="legend-neutral" /> Sin cambio</span>
                <span><i className="legend-negative" /> Pierde puntos</span>
              </div>
              <button className="primary-button spin-button" type="button" disabled={wheelSpinning} onClick={spinWheel}>
                {wheelSpinning ? '¡Girando!' : 'Girar ruleta'} <span aria-hidden="true">↻</span>
              </button>
            </section>
          )}

          {game.screen === 'optionalIntro' && (
            <section className="interstitial-card">
              <span className="interstitial-icon" aria-hidden="true">✨</span>
              <p className="eyebrow">Una oportunidad extra</p>
              <h1>¿Quieren ir por el doble, {activeTeam?.name}?</h1>
              <p className="interstitial-copy">
                Si responden bien, duplican los puntos que llevan en esta ronda; si llevan 0 puntos, reciben 2.
                Si fallan, el otro equipo podrá intentar robar esos puntos.
              </p>
              <div className="round-points-callout">
                <span>Lo que llevan en esta ronda</span>
                <strong>{pointsLabel(game.roundPoints[game.currentTeam])}</strong>
              </div>
              <div className="interstitial-actions">
                <button className="primary-button" type="button" onClick={startOptional}>¡Vamos por el doble! <span aria-hidden="true">→</span></button>
                <button className="secondary-button" type="button" onClick={skipOptional}>Pasar esta vez</button>
              </div>
            </section>
          )}

          {game.screen === 'stealIntro' && (
            <section className="interstitial-card steal-card">
              <span className="interstitial-icon" aria-hidden="true">🦊</span>
              <p className="eyebrow">¡Oportunidad de robo!</p>
              <h1>{activeTeam?.name}, pueden llevarse los puntos</h1>
              <p className="interstitial-copy">
                Una respuesta correcta les entrega los {pointsLabel(game.stealTarget === null ? 0 : game.roundPoints[game.stealTarget])}
                {' '}que {game.stealTarget === null ? 'el otro equipo' : game.teams[game.stealTarget].name} lleva en esta ronda.
              </p>
              <div className="interstitial-actions">
                <button className="primary-button" type="button" onClick={startSteal}>¡Intentar el robo! <span aria-hidden="true">→</span></button>
                <button className="secondary-button" type="button" onClick={skipSteal}>No arriesgar</button>
              </div>
            </section>
          )}

          {game.screen === 'roundSummary' && (
            <section className="interstitial-card summary-card">
              <span className="interstitial-icon" aria-hidden="true">🏁</span>
              <p className="eyebrow">Ronda {game.round} completada</p>
              <h1>¡Buen trabajo, equipos!</h1>
              <p className="interstitial-copy">Así quedó la ronda. ¡Todavía hay tiempo para remontar!</p>
              <div className="round-results">
                {game.teams.map((team, index) => (
                  <div key={index}>
                    <span>{team.name}</span>
                    <strong>{pointsLabel(game.roundPoints[index])}</strong>
                    <small>{team.score} puntos en total</small>
                  </div>
                ))}
              </div>
              <button className="primary-button" type="button" onClick={startNextRound}>
                Empezar ronda {game.round + 1} <span aria-hidden="true">→</span>
              </button>
            </section>
          )}

          {game.screen === 'finished' && (
            <section className="interstitial-card finished-card">
              <span className="interstitial-icon" aria-hidden="true">{game.teams[0].score === game.teams[1].score ? '🤝' : '🏆'}</span>
              <p className="eyebrow">¡Fin de la partida!</p>
              <h1>{game.teams[0].score === game.teams[1].score
                ? '¡Un empate espectacular!'
                : `¡${game.teams[game.teams[0].score > game.teams[1].score ? 0 : 1].name} gana!`}</h1>
              <p className="interstitial-copy">Gracias por compartir esta partida. ¡Lo importante es que se divirtieron juntos!</p>
              <div className="round-results final-results">
                {game.teams.map((team, index) => (
                  <div key={index}>
                    <span>{team.name}</span>
                    <strong>{pointsLabel(team.score)}</strong>
                    <small>{index === 0 ? 'Equipo 1' : 'Equipo 2'}</small>
                  </div>
                ))}
              </div>
              <button className="primary-button" type="button" onClick={() => setShowNewGameConfirm(true)}>
                Jugar otra vez <span aria-hidden="true">↻</span>
              </button>
            </section>
          )}

          <footer className="game-footer"><span aria-hidden="true">♥</span> Una partida para disfrutar juntos</footer>
        </main>
      )}

      {showNewGameConfirm && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowNewGameConfirm(false)
        }}>
          <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
            <span className="interstitial-icon" aria-hidden="true">🔄</span>
            <h2 id="confirm-title">¿Empezar una nueva partida?</h2>
            <p>El marcador y el progreso de esta partida se borrarán.</p>
            <div className="interstitial-actions">
              <button className="primary-button" type="button" onClick={startNewGame}>Sí, empezar de nuevo</button>
              <button className="secondary-button" type="button" onClick={() => setShowNewGameConfirm(false)}>Seguir jugando</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
