import "mocha";
import { expect } from "chai";
import {
  INutritionLink,
  Link_build,
  Link_isSameApp,
  Link_parse,
  Link_tagBytes,
  NTAG213_CAPACITY_BYTES,
} from "../../src/nutrition/links";
import {
  Nfc_errorCode,
  Nfc_listen,
  Nfc_parse,
  Nfc_readOnce,
  Nfc_tagUrl,
  Nfc_write,
  Nfc_writeAndVerify,
} from "../../src/nutrition/nfc";
import { IQuickContext, QuickLog_run, QuickLog_undo } from "../../src/nutrition/quickLog";
import { Store_create } from "../../src/nutrition/store";
import { INfcTag } from "../../src/nutrition/types";
import { counter, FakeNdefReader, memoryDb, namedError, nfcEvent, seededStore } from "./utils/nutritionTestUtils";

const BASE = "https://example.github.io/liftosaur/app/";
const parse = (href: string): INutritionLink | undefined => Link_parse(href, "/liftosaur");
const NOON = new Date(2026, 0, 15, 12, 30).getTime();

describe("Nutrition links", () => {
  it("reads the query, hash and path forms the same way", () => {
    const expected = { type: "log", id: "usual-orgain-smoothie" };
    expect(parse(`${BASE}?nutrition=log&meal=usual-orgain-smoothie`)).to.eql(expected);
    expect(parse(`${BASE}#/nutrition/log?meal=usual-orgain-smoothie`)).to.eql(expected);
    expect(parse(`${BASE}nutrition/log?meal=usual-orgain-smoothie`)).to.eql(expected);
    expect(parse(`${BASE}nutrition/log/?meal=usual-orgain-smoothie`)).to.eql(expected);
    expect(parse(`${BASE}nutrition/log/index.html?meal=usual-orgain-smoothie`)).to.eql(expected);
  });

  it("opens every documented screen", () => {
    expect(parse(`${BASE}nutrition`)).to.eql({ type: "open", screen: "today" });
    expect(parse(`${BASE}nutrition/recipes/rkp-01-x`)).to.eql({ type: "open", screen: "recipe", id: "rkp-01-x" });
    expect(parse(`${BASE}nutrition/grocery`)).to.eql({ type: "open", screen: "grocery" });
    expect(parse(`${BASE}#/nutrition/nfc`)).to.eql({ type: "open", screen: "nfc" });
    expect(parse(`${BASE}?nutrition=favorites`)).to.eql({ type: "open", screen: "favorites" });
  });

  it("reads grams, servings, section and an explicit kind", () => {
    expect(parse(`${BASE}?nutrition=log&food=ricecooked&grams=180&section=dinner`)).to.eql({
      type: "log",
      kind: "food",
      id: "ricecooked",
      portion: { grams: 180 },
      sectionId: "dinner",
    });
    expect(parse(`${BASE}?nutrition=log&recipe=r1&servings=1.5`)).to.eql({
      type: "log",
      kind: "recipe",
      id: "r1",
      portion: { servings: 1.5 },
    });
  });

  it("refuses broken amounts, ids and routes instead of guessing", () => {
    const bad = [
      "?nutrition=log",
      "?nutrition=log&meal=",
      "?nutrition=log&meal=<script>",
      "?nutrition=log&meal=a%2F..%2Fb",
      "?nutrition=log&meal=x&grams=-5",
      "?nutrition=log&meal=x&grams=1e9",
      "?nutrition=log&meal=x&servings=NaN",
      "?nutrition=log&meal=x&servings=0",
      "?nutrition=drop-table",
      "?nutrition=tag",
    ];
    expect(bad.map((query) => parse(BASE + query)?.type)).to.eql(bad.map(() => "invalid"));
  });

  it("ignores addresses that have nothing to do with nutrition", () => {
    expect(parse(BASE)).to.equal(undefined);
    expect(parse(`${BASE}?skipintro=1`)).to.equal(undefined);
    expect(parse("https://example.github.io/other/app/?nutrition=log&meal=x")).to.equal(undefined);
    expect(parse("not a url")).to.equal(undefined);
    expect(parse(`${BASE}nutritionist`)).to.equal(undefined);
  });

  it("round-trips what it builds and stays short enough for an NTAG213 tag", () => {
    const links: Exclude<INutritionLink, { type: "invalid" }>[] = [
      { type: "log", id: "usual-white-rice", portion: { grams: 200 }, sectionId: "dinner" },
      { type: "log", kind: "recipe", id: "r1", portion: { servings: 2 } },
      { type: "open", screen: "recipe", id: "r1" },
      { type: "open", screen: "grocery" },
      { type: "tag", id: "k3f9a" },
      { type: "repeat-last" },
      { type: "copy-yesterday" },
    ];
    expect(links.map((link) => parse(Link_build(BASE, link)))).to.eql(links);
    expect(Link_tagBytes(Nfc_tagUrl(BASE, "k3f9a"))).to.be.lessThan(NTAG213_CAPACITY_BYTES);
  });

  it("knows its own address", () => {
    expect(Link_isSameApp(`${BASE}?nutrition=today`, BASE)).to.equal(true);
    expect(Link_isSameApp("https://evil.example/liftosaur/app/?nutrition=today", BASE)).to.equal(false);
  });
});

describe("Nutrition NFC", () => {
  const factory = (): FakeNdefReader => new FakeNdefReader();
  beforeEach(() => FakeNdefReader.reset());

  it("writes a URL record and reads it back", async () => {
    const url = Nfc_tagUrl(BASE, "k3f9a");
    expect(await Nfc_writeAndVerify(factory, url)).to.eql({ success: true, data: { verified: true } });
    expect(FakeNdefReader.written).to.eql([url]);
  });

  it("reports a tag that reads back something else", async () => {
    FakeNdefReader.corrupt = true;
    const result = await Nfc_writeAndVerify(factory, Nfc_tagUrl(BASE, "k3f9a"));
    expect(!result.success && result.error.code).to.equal("mismatch");
  });

  it("says when a written tag could not be read back", async () => {
    FakeNdefReader.scanError = namedError("NotAllowedError");
    expect(await Nfc_writeAndVerify(factory, BASE)).to.eql({ success: true, data: { verified: false } });
  });

  it("explains missing support, permission, NFC off, a moved tag and a locked tag", async () => {
    const unsupported = await Nfc_write(undefined, BASE);
    expect(!unsupported.success && unsupported.error.code).to.equal("unsupported");
    expect(Nfc_errorCode(namedError("NotAllowedError"), "scan")).to.equal("permission");
    expect(Nfc_errorCode(namedError("NotReadableError"), "scan")).to.equal("off");
    expect(Nfc_errorCode(namedError("NotSupportedError"), "scan")).to.equal("off");
    expect(Nfc_errorCode(namedError("NetworkError"), "write")).to.equal("moved");
    expect(Nfc_errorCode(namedError("NetworkError", "Tag is read-only"), "write")).to.equal("read-only");
    expect(Nfc_errorCode(namedError("Odd"), "write")).to.equal("unknown");
    FakeNdefReader.writeError = namedError("NetworkError", "Tag capacity exceeded");
    const full = await Nfc_write(factory, `${BASE}?${"x".repeat(200)}`);
    expect(!full.success && full.error.code).to.equal("too-long");
  });

  it("stops waiting when no tag shows up", async () => {
    const result = await Nfc_readOnce(factory, { timeoutMs: 5 });
    expect(!result.success && result.error.code).to.equal("timeout");
  });

  it("separates its own links from other tags and empty tags", () => {
    const own = Nfc_parse(nfcEvent(Nfc_tagUrl(BASE, "k3f9a")), BASE, "/liftosaur");
    expect(own).to.deep.include({ type: "link", link: { type: "tag", id: "k3f9a" } });
    expect(Nfc_parse(nfcEvent("https://evil.example/?nutrition=log&meal=x"), BASE, "/liftosaur").type).to.equal(
      "foreign"
    );
    expect(Nfc_parse(nfcEvent("hello", "text"), BASE, "/liftosaur").type).to.equal("empty");
    expect(Nfc_parse({ message: { records: [] } }, BASE, "/liftosaur").type).to.equal("empty");
  });

  it("listens until it is stopped", async () => {
    FakeNdefReader.tag = Nfc_tagUrl(BASE, "k3f9a");
    const seen: number[] = [];
    const listening = await Nfc_listen(
      factory,
      (event) => seen.push(event.message.records.length),
      () => undefined
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(seen).to.eql([1]);
    if (listening.success) {
      listening.data();
    }
  });
});

describe("Nutrition quick log", () => {
  async function setup(): Promise<IQuickContext & { clock: { now: number } }> {
    const { store } = await seededStore();
    const clock = { now: NOON };
    return { store, now: () => clock.now, newId: counter(), clock };
  }
  const smoothie: INutritionLink = { type: "log", id: "usual-orgain-smoothie" };

  it("logs once and holds back a second tap inside the window", async () => {
    const context = await setup();
    const first = await QuickLog_run(smoothie, context);
    expect(first).to.deep.include({ type: "logged", duplicate: false, title: "Logged" });
    context.clock.now += 4000;
    const second = await QuickLog_run(smoothie, context);
    expect(second).to.deep.include({ type: "logged", duplicate: true, title: "Already logged just now" });
    expect(second.type === "logged" && second.total.nutrients.protein).to.equal(42);
    expect(Object.keys(context.store.get()!.logs)).to.have.length(1);
    context.clock.now += 11000;
    await QuickLog_run(smoothie, context);
    expect(Object.keys(context.store.get()!.logs)).to.have.length(2);
  });

  it("shares the window between two open windows", async () => {
    const db = memoryDb();
    const contexts = [Store_create(db), Store_create(db)].map((store, index) => ({
      store,
      now: () => NOON,
      newId: counter(`w${index}`),
    }));
    const results = await Promise.all(contexts.map((context) => QuickLog_run(smoothie, context)));
    expect(results.map((result) => result.type === "logged" && result.duplicate).sort()).to.eql([false, true]);
    expect(Object.keys(db.raw.logs)).to.have.length(1);
  });

  it("logs again right after an undo", async () => {
    const context = await setup();
    const first = await QuickLog_run(smoothie, context);
    if (first.type !== "logged") {
      throw new Error("not logged");
    }
    await QuickLog_undo(first, context.store);
    expect(context.store.get()!.logs).to.eql({});
    expect(await QuickLog_run(smoothie, context)).to.deep.include({ duplicate: false });
  });

  it("looks for a saved meal first, then a recipe, then a food", async () => {
    const context = await setup();
    const run = async (id: string): Promise<string> => {
      const result = await QuickLog_run({ type: "log", id, portion: { servings: 1 } }, context);
      return result.type === "logged" ? result.detail : result.type;
    };
    expect(await run("rkp-39-garlic-sesame-edamame")).to.equal("Garlic Sesame Edamame");
    expect(await run("banana")).to.equal("Bananas, raw");
    expect(await run("nothing-here")).to.equal("message");
    expect(Object.keys(context.store.get()!.logs)).to.have.length(2);
  });

  it("asks for the rice weight when none is saved", async () => {
    const context = await setup();
    const link: INutritionLink = { type: "log", id: "usual-white-rice" };
    expect(await QuickLog_run(link, context)).to.deep.include({ type: "needs-portion", id: "usual-white-rice" });
    const weighed = await QuickLog_run({ ...link, portion: { grams: 200 } }, context);
    expect(weighed.type === "logged" && weighed.total.nutrients.calories).to.equal(260);
  });

  it("follows a tag's current meal and explains tags that are off, deleted, empty or unknown", async () => {
    const context = await setup();
    const tag: INfcTag = {
      id: "t1",
      name: "Shaker",
      location: "Shaker",
      enabled: true,
      createdAt: NOON,
      action: { type: "log", kind: "meal", id: "usual-orgain-smoothie" },
    };
    const save = (change: Partial<INfcTag>): Promise<unknown> =>
      context.store.commit([{ store: "tags", key: "t1", value: { ...tag, ...change } }]);
    const run = async (id: string = "t1"): Promise<string> => {
      context.clock.now += 60000;
      const result = await QuickLog_run({ type: "tag", id }, context, "nfc");
      return result.type === "message" || result.type === "logged" ? result.detail : result.type;
    };
    await save({});
    expect(await run()).to.equal("Orgain vegan smoothie with berries");
    await save({ action: { type: "log", kind: "food", id: "banana", portion: { grams: 118 } } });
    expect(await run()).to.equal("Bananas, raw");
    await save({ enabled: false });
    expect(await run()).to.contain("switched off");
    await save({ deletedAt: 5 });
    expect(await run()).to.contain("deleted");
    await save({ action: undefined });
    expect(await run()).to.contain("no meal assigned");
    expect(await run("zz")).to.contain("isn't set up");
    expect(Object.values(context.store.get()!.logs).map((entry) => entry.via)).to.eql(["nfc", "nfc"]);
  });

  it("repeats the last meal and copies yesterday once", async () => {
    const context = await setup();
    expect(await QuickLog_run({ type: "repeat-last" }, context)).to.deep.include({ type: "message" });
    await QuickLog_run(smoothie, context);
    context.clock.now += 24 * 60 * 60 * 1000;
    expect(await QuickLog_run({ type: "copy-yesterday" }, context)).to.deep.include({
      detail: "1 entry from yesterday",
    });
    expect(await QuickLog_run({ type: "copy-yesterday" }, context)).to.deep.include({ duplicate: true });
    context.clock.now += 60000;
    expect(await QuickLog_run({ type: "repeat-last" }, context)).to.deep.include({ type: "logged", duplicate: false });
    expect(Object.keys(context.store.get()!.logs)).to.have.length(3);
  });
});
