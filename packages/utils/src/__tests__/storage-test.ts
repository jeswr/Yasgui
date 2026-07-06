import { describe, it, afterEach } from "mocha";
import * as chai from "chai";
import store from "store";
import Storage from "../Storage";
const expect = chai.expect;

describe("Storage", function () {
  const originalSet = store.set;
  afterEach(function () {
    store.set = originalSet;
    store.clearAll();
  });

  it("stores and retrieves values", function () {
    const storage = new Storage("test-namespace");
    storage.set("someKey", "someValue", 1000, () => {});
    expect(storage.get("someKey")).to.equal("someValue");
  });

  it("calls the quota handler without rethrowing when the storage quota is exceeded", function () {
    const storage = new Storage("test-namespace");
    //modern browsers throw a DOMException with this name when localstorage is full
    const quotaError = new Error("The quota has been exceeded.");
    quotaError.name = "QuotaExceededError";
    store.set = () => {
      throw quotaError;
    };
    let handledError: unknown;
    storage.set("someKey", "someValue", 1000, (e) => {
      handledError = e;
    });
    expect(handledError).to.equal(quotaError);
  });

  it("rethrows non-quota errors", function () {
    const storage = new Storage("test-namespace");
    store.set = () => {
      throw new Error("something else went wrong");
    };
    expect(() => storage.set("someKey", "someValue", 1000, () => {})).to.throw("something else went wrong");
  });
});
