package durak.server

import cats.effect.IO
import cats.effect.unsafe.implicits.global
import durak.engine.JsonCodecs.given
import durak.http.QaPresetRoutes
import durak.lobby.QuickPairingService
import durak.rooms.RoomManager
import durak.session.SessionStore
import io.circe.{Json, parser}
import io.circe.syntax.*
import org.http4s.*
import org.http4s.circe.CirceEntityEncoder.*
import org.http4s.headers.`Content-Type`

import scala.concurrent.duration.*

/**
 * T-90-feedback-20261217_235757-1: the Milestone 1 QA Scenario presets have been
 * removed from `GameRoutes` and `GameManager`. The legacy preset endpoints must
 * be unmounted (404 NotFound), while `GET /api/health` and the Milestone 2
 * `QaPresetRoutes` endpoints keep working.
 */
class PresetSuite extends munit.FunSuite:

  private def newManager: GameManager =
    GameManager
      .create(BotTiming(randomBotDelay = 5.millis, initialBotStartDelay = 5.millis))
      .unsafeRunSync()

  private def send(manager: GameManager, request: Request[IO]): (Status, Json) =
    GameRoutes
      .restRoutes(manager)
      .orNotFound
      .run(request)
      .flatMap(response =>
        response.bodyText.compile.string.map { body =>
          val json = parser
            .parse(body)
            .getOrElse(Json.obj("body" -> Json.fromString(body)))
          (response.status, json)
        }
      )
      .unsafeRunSync()

  private def post(manager: GameManager, path: String, body: Json): (Status, Json) =
    send(
      manager,
      Request[IO](Method.POST, Uri.unsafeFromString(path))
        .withEntity(body)
        .withContentType(`Content-Type`(MediaType.application.json))
    )

  private def get(manager: GameManager, path: String): (Status, Json) =
    send(manager, Request[IO](Method.GET, Uri.unsafeFromString(path)))

  private val legacyPresetIds: Vector[String] = Vector(
    "qa-normal-6-actions",
    "qa-medium-14-expand",
    "qa-large-30-compress",
    "qa-single-card",
    "qa-table-collapse-right",
    "qa-surrender-timer",
    "qa-fast-bots",
    "3p-redirect-bob",
    "chaos-4p",
    "surrender-half-off",
    "defenseless-surrender",
    "discard-and-endgame",
    "transparent-mode",
    "full-hand-pickup",
    "throw-in-visibility-4p",
    "throw-in-capacity-cap",
    "huge-hand-36",
    "huge-hand-52",
    "throw-in-multi-qa",
    "large-hand-stress",
    "throw-in-visibility-3p",
    "mega-hand-30"
  )

  test("all legacy Milestone 1 preset endpoints return 404 NotFound") {
    val manager = newManager
    legacyPresetIds.foreach { presetId =>
      val (pathStatus, pathJson) =
        post(manager, s"/api/games/preset/$presetId", Json.obj())
      assertEquals(pathStatus, Status.NotFound, s"$presetId path: ${pathJson.noSpaces}")

      val (bodyStatus, bodyJson) =
        post(manager, "/api/games/preset", Json.obj("preset" -> presetId.asJson))
      assertEquals(bodyStatus, Status.NotFound, s"$presetId body: ${bodyJson.noSpaces}")

      val (debugStatus, debugJson) =
        post(manager, s"/api/debug/preset/$presetId", Json.obj())
      assertEquals(debugStatus, Status.NotFound, s"$presetId debug: ${debugJson.noSpaces}")
    }
  }

  test("legacy preset catalog listings return 404 NotFound") {
    val manager = newManager

    assertEquals(get(manager, "/api/presets")._1, Status.NotFound)
    assertEquals(get(manager, "/api/games/presets")._1, Status.NotFound)
  }

  test("GET /api/health remains ready after the preset removal") {
    val (status, json) = get(newManager, "/api/health")

    assertEquals(status, Status.Ok)
    assertEquals(json.hcursor.get[String]("status").toOption, Some("ok"))
  }

  test("Milestone 2 QA presets remain wired and seed the lobby") {
    val store = SessionStore.inMemory[IO].unsafeRunSync()
    val rooms = RoomManager
      .create[IO](startTurnClocks = false, botMoveDelay = 10.seconds)
      .unsafeRunSync()
    val quickPairing = QuickPairingService.create[IO](rooms).unsafeRunSync()
    val response = QaPresetRoutes
      .routes(store, rooms, quickPairing)
      .orNotFound
      .run(Request[IO](Method.POST, Uri.unsafeFromString("/api/qa/presets/seed-lobby")))
      .unsafeRunSync()
    assertEquals(response.status, Status.Ok)
  }
