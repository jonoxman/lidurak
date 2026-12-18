package durak.server

import cats.effect.*
import durak.engine.*

import scala.concurrent.duration.*

/**
 * Bot pacing every room the manager creates. Production uses the GameActor
 * defaults (`50 ms` between RandomBot moves, `500 ms` before the first one,
 * ITEM-NEW3); a test suite can build a manager with tiny values so bot matches
 * stay fast.
 */
case class BotTiming(
    randomBotDelay: FiniteDuration = GameActor.DefaultRandomBotDelay,
    initialBotStartDelay: FiniteDuration = GameActor.DefaultInitialBotStartDelay
)

object BotTiming:
  /** The production pacing: fast RandomBot play after a half-second start pause. */
  val Default: BotTiming = BotTiming()

/** An in-memory registry of live game rooms, keyed by their generated game id. */
class GameManager(
    rooms: Ref[IO, Map[String, GameRoom]],
    botTiming: BotTiming = BotTiming.Default
):

  /** Creates a room with a fresh unique id and registers it. */
  def createGame(config: GameConfig, playerNames: Vector[String]): IO[GameRoom] =
    def build: IO[GameRoom] =
      GameActor.create(
        config,
        playerNames,
        randomBotDelay = botTiming.randomBotDelay,
        initialBotStartDelay = botTiming.initialBotStartDelay
      )
    register(build, build)

  def getRoom(gameId: String): IO[Option[GameRoom]] =
    rooms.get.map(_.get(gameId))

  /**
   * Starts a fresh match with the room's seats, names and settings, so a rematch
   * keeps `allowRedirect`, `chaosMode`, `transparentMode`, `devMode` and the
   * per-seat human / bot split exactly as they were. Only the deal seed is
   * renewed. An unknown id returns `None`, which the route answers with a 404.
   */
  def rematch(gameId: String): IO[Option[GameRoom]] =
    getRoom(gameId).flatMap {
      case None => IO.pure(None)
      case Some(room) =>
        room.stateRef.get.flatMap { state =>
          val config = state.config.copy(seed = System.currentTimeMillis())
          createGame(config, state.players.map(_.name)).map(Some(_))
        }
    }

  /**
   * Stores `room` unless its id is taken. Ids are 8 characters, so a collision is
   * only possible in theory; `onCollision` then builds the same game again under
   * a fresh id.
   */
  private def register(room: IO[GameRoom], onCollision: IO[GameRoom]): IO[GameRoom] =
    room.flatMap { created =>
      rooms
        .modify { current =>
          if current.contains(created.gameId) then (current, false)
          else (current.updated(created.gameId, created), true)
        }
        .flatMap { registered =>
          if registered then IO.pure(created) else register(onCollision, onCollision)
        }
    }

object GameManager:

  /** Game ids are short and shareable: exactly this many characters. */
  val GameIdLength: Int = 8

  private val GameIdAlphabet =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

  private val GameIdRandom = new java.security.SecureRandom()

  /** A fresh 8-character alphanumeric game id, e.g. `aB3dE9fZ`. */
  def generateGameId(): String =
    (1 to GameIdLength)
      .map(_ => GameIdAlphabet(GameIdRandom.nextInt(GameIdAlphabet.length)))
      .mkString

  /** A manager with the production bot pacing. */
  def create: IO[GameManager] = create(BotTiming.Default)

  /** A manager with explicit bot pacing, so tests can keep bot matches fast. */
  def create(botTiming: BotTiming): IO[GameManager] =
    Ref.of[IO, Map[String, GameRoom]](Map.empty).map(new GameManager(_, botTiming))
