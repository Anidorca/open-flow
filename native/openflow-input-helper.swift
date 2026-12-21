import ApplicationServices
import Cocoa
import Foundation

// MARK: - Output Helpers

private let outputLock = NSLock()
private let syntheticEventMarker: Int64 = 0x4F46_5041_5354_4501
private let pasteDispatchQueue = DispatchQueue(
  label: "com.openflow.input-helper.paste",
  qos: .userInteractive
)
private let contextDispatchQueue = DispatchQueue(
  label: "com.openflow.input-helper.context",
  qos: .userInteractive
)

private func nowMs() -> Int64 {
  Int64(Date().timeIntervalSince1970 * 1000.0)
}

private func currentArch() -> String {
  #if arch(arm64)
    return "arm64"
  #elseif arch(x86_64)
    return "x86_64"
  #else
    return "unknown"
  #endif
}

private func emitJSON(_ object: [String: Any]) {
  guard JSONSerialization.isValidJSONObject(object),
    let data = try? JSONSerialization.data(withJSONObject: object, options: []),
    let line = String(data: data, encoding: .utf8)
  else {
    return
  }

  outputLock.lock()
  defer { outputLock.unlock() }
  if let outData = (line + "\n").data(using: .utf8) {
    FileHandle.standardOutput.write(outData)
  }
}

// MARK: - Key & Mouse Mapping

private let modifierOrder: [String] = [
  "Ctrl",
  "RightCtrl",
  "Alt",
  "RightAlt",
  "Shift",
  "RightShift",
  "Cmd",
  "RightCmd",
  "Fn",
  "CapsLock",
]

private let modifierKeyCodes: Set<Int> = [
  54, // RightCmd
  55, // Cmd (Left)
  56, // Shift (Left)
  57, // CapsLock
  58, // Alt / Left Option
  59, // Ctrl / Left Control
  60, // RightShift
  61, // RightAlt / Right Option
  62, // RightCtrl / Right Control
  63, // Fn / Globe
]

// Device-dependent macOS NX_DEVICE* key masks from <IOKit/hidsystem/IOLLEvent.h>
private let nxDeviceLCtlMask: UInt64 = 0x0000_0001
private let nxDeviceLShiftMask: UInt64 = 0x0000_0002
private let nxDeviceRShiftMask: UInt64 = 0x0000_0004
private let nxDeviceLCmdMask: UInt64 = 0x0000_0008
private let nxDeviceRCmdMask: UInt64 = 0x0000_0010
private let nxDeviceLAltMask: UInt64 = 0x0000_0020
private let nxDeviceRAltMask: UInt64 = 0x0000_0040
private let nxDeviceRCtlMask: UInt64 = 0x0000_2000
private let nxAlphaShiftStatelessMask: UInt64 = 0x0100_0000
private let nxDeviceAlphaShiftStatelessMask: UInt64 = 0x0000_0080
private let nxAnyAlphaShiftStatelessMask: UInt64 =
  nxAlphaShiftStatelessMask | nxDeviceAlphaShiftStatelessMask

private let modifierNameToKeyCode: [String: Int] = [
  "Fn": 63,
  "Alt": 58,
  "RightAlt": 61,
  "Ctrl": 59,
  "RightCtrl": 62,
  "Cmd": 55,
  "RightCmd": 54,
  "Shift": 56,
  "RightShift": 60,
  "CapsLock": 57,
]

private let keyCodeToName: [Int: String] = [
  // Modifiers & special dictation keys
  63: "Fn",
  58: "Alt",
  61: "RightAlt",
  59: "Ctrl",
  62: "RightCtrl",
  55: "Cmd",
  54: "RightCmd",
  56: "Shift",
  60: "RightShift",
  57: "CapsLock",
  49: "Space",
  53: "Escape",

  // Extended function keys (MX Keys / Apple Extended / macOS)
  105: "F13",
  107: "F14",
  113: "F15",
  106: "F16",
  64: "F17",
  79: "F18",
  80: "F19",
  90: "F20",

  // Standard function keys
  122: "F1",
  120: "F2",
  99: "F3",
  118: "F4",
  96: "F5",
  97: "F6",
  98: "F7",
  100: "F8",
  101: "F9",
  109: "F10",
  103: "F11",
  111: "F12",

  // Navigation & editing
  36: "Return",
  48: "Tab",
  51: "Backspace",
  117: "Delete",
  115: "Home",
  119: "End",
  116: "PageUp",
  121: "PageDown",
  123: "Left",
  124: "Right",
  125: "Down",
  126: "Up",

  // Letters (ANSI US layout virtual keycodes)
  0: "A",
  11: "B",
  8: "C",
  2: "D",
  14: "E",
  3: "F",
  5: "G",
  4: "H",
  34: "I",
  38: "J",
  40: "K",
  37: "L",
  46: "M",
  45: "N",
  31: "O",
  35: "P",
  12: "Q",
  15: "R",
  1: "S",
  17: "T",
  32: "U",
  9: "V",
  13: "W",
  7: "X",
  16: "Y",
  6: "Z",

  // Digits
  29: "0",
  18: "1",
  19: "2",
  20: "3",
  21: "4",
  23: "5",
  22: "6",
  26: "7",
  28: "8",
  25: "9",

  // Punctuation
  27: "Minus",
  24: "=",
  33: "[",
  30: "]",
  42: "\\",
  41: ";",
  39: "'",
  43: ",",
  47: ".",
  44: "/",
  50: "`",
]

private func mouseButtonName(for buttonNumber: Int) -> String? {
  switch buttonNumber {
  case 2:
    return "MouseMiddle"
  case 3...15:
    return "Mouse\(buttonNumber + 1)"
  case 16...:
    return "Mouse\(buttonNumber + 1)"
  default:
    return nil
  }
}

private func isMouseTokenName(_ name: String) -> Bool {
  name.hasPrefix("Mouse")
}

private func canonicalTapKey(for tokenName: String) -> String {
  switch tokenName {
  case "Ctrl", "RightCtrl":
    return "Ctrl"
  case "Alt", "RightAlt":
    return "Alt"
  case "Cmd", "RightCmd":
    return "Cmd"
  case "Shift", "RightShift":
    return "Shift"
  default:
    return tokenName
  }
}

// MARK: - Trigger Matcher

private enum TriggerToken: Hashable {
  case anyCtrl
  case leftCtrl
  case rightCtrl
  case anyAlt
  case leftAlt
  case rightAlt
  case anyCmd
  case leftCmd
  case rightCmd
  case anyShift
  case leftShift
  case rightShift
  case exact(String)

  func matches(_ heldToken: String) -> Bool {
    switch self {
    case .anyCtrl:
      return heldToken == "Ctrl" || heldToken == "RightCtrl"
    case .leftCtrl:
      return heldToken == "Ctrl"
    case .rightCtrl:
      return heldToken == "RightCtrl"
    case .anyAlt:
      return heldToken == "Alt" || heldToken == "RightAlt"
    case .leftAlt:
      return heldToken == "Alt"
    case .rightAlt:
      return heldToken == "RightAlt"
    case .anyCmd:
      return heldToken == "Cmd" || heldToken == "RightCmd"
    case .leftCmd:
      return heldToken == "Cmd"
    case .rightCmd:
      return heldToken == "RightCmd"
    case .anyShift:
      return heldToken == "Shift" || heldToken == "RightShift"
    case .leftShift:
      return heldToken == "Shift"
    case .rightShift:
      return heldToken == "RightShift"
    case .exact(let expected):
      return heldToken == expected
    }
  }

  var isModifier: Bool {
    switch self {
    case .anyCtrl, .leftCtrl, .rightCtrl,
      .anyAlt, .leftAlt, .rightAlt,
      .anyCmd, .leftCmd, .rightCmd,
      .anyShift, .leftShift, .rightShift:
      return true
    case .exact(let name):
      return name == "Fn"
    }
  }

  var isCapsLock: Bool {
    if case .exact("CapsLock") = self {
      return true
    }
    return false
  }

  var mouseName: String? {
    if case .exact(let name) = self, isMouseTokenName(name) {
      return name
    }
    return nil
  }
}

private enum TriggerRole: String {
  case dictate
  case send
}

private struct TriggerSignature: Hashable {
  let isDoubleTap: Bool
  let tokens: Set<TriggerToken>
}

private struct CompiledTrigger {
  let raw: String
  let role: TriggerRole
  let tokens: [TriggerToken]
  let isDoubleTap: Bool
  let includesCapsLock: Bool
  let isModifierOnly: Bool
  let isSingleMouseButton: Bool
  let mouseTokenNames: Set<String>

  static func compile(raw: String, role: TriggerRole) -> CompiledTrigger? {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return nil }

    // Support Double<Token> triggers (e.g. DoubleControl, DoubleFn, DoubleAlt, DoubleRightAlt,
    // DoubleCommand, DoubleShift, DoubleSpace, DoubleMouse4..DoubleMouse16).
    if trimmed.lowercased().hasPrefix("double") && trimmed.count > 6 {
      var suffix = String(trimmed.dropFirst(6)).trimmingCharacters(in: .whitespacesAndNewlines)
      while let first = suffix.first, first == "+" || first == "-" || first == "_" {
        suffix.removeFirst()
        suffix = suffix.trimmingCharacters(in: .whitespacesAndNewlines)
      }
      if !suffix.isEmpty,
        !suffix.lowercased().hasPrefix("double"),
        !suffix.contains("+"),
        let baseToken = parseToken(suffix)
      {
        let tokens = [baseToken]
        let includesCapsLock = baseToken.isCapsLock
        let isModifierOnly = baseToken.isModifier
        let mouseNames = Set(tokens.compactMap { $0.mouseName })
        let isSingleMouseButton = mouseNames.count == 1
        return CompiledTrigger(
          raw: trimmed,
          role: role,
          tokens: tokens,
          isDoubleTap: true,
          includesCapsLock: includesCapsLock,
          isModifierOnly: isModifierOnly,
          isSingleMouseButton: isSingleMouseButton,
          mouseTokenNames: mouseNames
        )
      }
      return nil
    }

    let rawParts: [String]
    if trimmed.hasSuffix("++") {
      let prefix = String(trimmed.dropLast(2))
      rawParts = prefix.split(separator: "+", omittingEmptySubsequences: false).map(String.init) + ["+"]
    } else {
      rawParts = trimmed.split(separator: "+", omittingEmptySubsequences: false).map(String.init)
    }

    var tokens: [TriggerToken] = []
    var seen: Set<TriggerToken> = []

    for part in rawParts {
      let piece = part.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !piece.isEmpty, let token = parseToken(piece) else {
        return nil
      }
      if !seen.contains(token) {
        seen.insert(token)
        tokens.append(token)
      }
    }

    guard !tokens.isEmpty else { return nil }

    let includesCapsLock = tokens.contains(where: { $0.isCapsLock })
    let isModifierOnly = !tokens.isEmpty && tokens.allSatisfy { $0.isModifier }
    let mouseNames = Set(tokens.compactMap { $0.mouseName })
    let isSingleMouseButton = tokens.count == 1 && mouseNames.count == 1

    return CompiledTrigger(
      raw: trimmed,
      role: role,
      tokens: tokens,
      isDoubleTap: false,
      includesCapsLock: includesCapsLock,
      isModifierOnly: isModifierOnly,
      isSingleMouseButton: isSingleMouseButton,
      mouseTokenNames: mouseNames
    )
  }

  private static func parseToken(_ token: String) -> TriggerToken? {
    switch token.lowercased() {
    case "ctrl", "control", "⌃":
      return .anyCtrl
    case "leftctrl", "leftcontrol", "lctrl", "controlleft":
      return .leftCtrl
    case "rightctrl", "rightcontrol", "rctrl", "controlright":
      return .rightCtrl
    case "alt", "opt", "option", "⌥":
      return .anyAlt
    case "leftalt", "leftopt", "leftoption", "lalt", "lopt", "altleft", "optionleft":
      return .leftAlt
    case "rightalt", "rightopt", "rightoption", "ralt", "ropt", "altright", "optionright":
      return .rightAlt
    case "cmd", "command", "⌘", "cmdorctrl", "commandorcontrol", "super", "meta", "win", "windows":
      return .anyCmd
    case "leftcmd", "leftcommand", "lcmd", "metaleft", "commandleft":
      return .leftCmd
    case "rightcmd", "rightcommand", "rcmd", "metaright", "commandright":
      return .rightCmd
    case "shift", "⇧":
      return .anyShift
    case "leftshift", "lshift", "shiftleft":
      return .leftShift
    case "rightshift", "rshift", "shiftright":
      return .rightShift
    case "fn", "globe", "function":
      return .exact("Fn")
    case "capslock":
      return .exact("CapsLock")
    case "space", "spacebar", " ":
      return .exact("Space")
    case "esc", "escape":
      return .exact("Escape")
    case "enter", "return":
      return .exact("Return")
    case "tab":
      return .exact("Tab")
    case "backspace":
      return .exact("Backspace")
    case "del", "delete":
      return .exact("Delete")
    case "up", "arrowup":
      return .exact("Up")
    case "down", "arrowdown":
      return .exact("Down")
    case "left", "arrowleft":
      return .exact("Left")
    case "right", "arrowright":
      return .exact("Right")
    case "home":
      return .exact("Home")
    case "end":
      return .exact("End")
    case "pageup", "pgup":
      return .exact("PageUp")
    case "pagedown", "pgdn":
      return .exact("PageDown")
    case "minus", "-":
      return .exact("Minus")
    case "plus", "+":
      return .exact("Plus")
    case "mousemiddle", "mouse3", "middlemouse", "middleclick":
      return .exact("MouseMiddle")
    case "mouse4", "mouseback", "sideback":
      return .exact("Mouse4")
    case "mouse5", "mouseforward", "sideforward":
      return .exact("Mouse5")
    case "mouse6", "mousethumb", "thumbbutton":
      return .exact("Mouse6")
    case "mouse7":
      return .exact("Mouse7")
    default:
      let upper = token.uppercased()
      if upper.count == 1, let ch = upper.first, ch.isLetter || ch.isNumber {
        return .exact(upper)
      }
      if upper.hasPrefix("F"), let n = Int(upper.dropFirst()), (1...24).contains(n) {
        return .exact("F\(n)")
      }
      if upper.hasPrefix("MOUSE"), let n = Int(upper.dropFirst(5)), n >= 4 {
        return .exact("Mouse\(n)")
      }
      return .exact(token)
    }
  }

  /// Checks whether `held` satisfies this trigger for activation.
  func matchesForActivation(held: Set<String>) -> Bool {
    // Pure single-button mouse triggers activate regardless of unrelated keyboard state (e.g. CapsLock).
    if isSingleMouseButton, let mouseName = mouseTokenNames.first {
      return held.contains(mouseName)
    }

    let relevantHeld: Set<String>
    if includesCapsLock {
      relevantHeld = held
    } else {
      relevantHeld = held.filter { $0 != "CapsLock" }
    }

    guard relevantHeld.count == tokens.count else {
      return false
    }

    // Verify 1-to-1 matching between tokens and currently held inputs.
    var remaining = relevantHeld
    for token in tokens {
      guard let matched = remaining.first(where: { token.matches($0) }) else {
        return false
      }
      remaining.remove(matched)
    }
    return remaining.isEmpty
  }

  /// Checks whether an already-active trigger is still held.
  func isStillHeld(held: Set<String>) -> Bool {
    for token in tokens {
      if !held.contains(where: { token.matches($0) }) {
        return false
      }
    }
    return true
  }
}

// MARK: - Input Engine (Main-Thread Owned)

private final class InputEngine {
  var eventTap: CFMachPort?
  var canSuppress: Bool = false

  private var testMode: Bool = false
  private var compiledTriggers: [CompiledTrigger] = []
  private var heldKeys: Set<String> = []
  private var heldMouseButtons: Set<String> = []
  private var activeTriggers: [String: TriggerRole] = [:]
  private var abortedTriggers: Set<String> = []
  private var suppressedMouseButtons: Set<Int> = []
  private var suppressedKeyCodes: Set<Int> = []
  private var lastTapDownMs: [String: Int64] = [:]
  private var lastTapUpMs: [String: Int64] = [:]
  private var lastTapUpToken: [String: String] = [:]
  private var chordedTapTokens: Set<String> = []
  private var latchedDoubleTriggers: Set<String> = []
  private var lastNonModifierKeyDownAtMs: Int64 = 0
  private var lastCapsLockFlag: Bool =
    CGEventSource.flagsState(.combinedSessionState).contains(.maskAlphaShift)
  private var capsLockStatelessDown: Bool = false

  private var currentRawTriggers: [String] = []
  private var currentRawSendTriggers: [String] = []

  func applyConfig(triggers: [String]?, sendTriggers: [String]?, testMode: Bool?) {
    if let triggers = triggers {
      self.currentRawTriggers = triggers
    }
    if let sendTriggers = sendTriggers {
      self.currentRawSendTriggers = sendTriggers
    }
    let nextTestMode = testMode ?? self.testMode

    var nextCompiled: [CompiledTrigger] = []
    var seenRaw: Set<String> = []
    var seenSignatures: Set<TriggerSignature> = []

    for raw in self.currentRawTriggers {
      if let compiled = CompiledTrigger.compile(raw: raw, role: .dictate) {
        let sig = TriggerSignature(isDoubleTap: compiled.isDoubleTap, tokens: Set(compiled.tokens))
        if !seenRaw.contains(compiled.raw) && !seenSignatures.contains(sig) {
          seenRaw.insert(compiled.raw)
          seenSignatures.insert(sig)
          nextCompiled.append(compiled)
        }
      }
    }

    for raw in self.currentRawSendTriggers {
      if let compiled = CompiledTrigger.compile(raw: raw, role: .send) {
        let sig = TriggerSignature(isDoubleTap: compiled.isDoubleTap, tokens: Set(compiled.tokens))
        if !seenRaw.contains(compiled.raw) && !seenSignatures.contains(sig) {
          seenRaw.insert(compiled.raw)
          seenSignatures.insert(sig)
          nextCompiled.append(compiled)
        }
      }
    }

    let ts = nowMs()
    let validRawSet = Set(nextCompiled.map { $0.raw })

    // If entering testMode or removing a currently active trigger, release active triggers cleanly.
    if nextTestMode || !activeTriggers.isEmpty {
      for (raw, role) in activeTriggers {
        if nextTestMode || !validRawSet.contains(raw) {
          emitTriggerEvent(action: "up", trigger: raw, role: role, timestamp: ts)
          activeTriggers.removeValue(forKey: raw)
        }
      }
    }

    if nextTestMode {
      self.abortedTriggers.removeAll()
    } else {
      self.abortedTriggers = self.abortedTriggers.filter { validRawSet.contains($0) }
    }
    self.lastTapDownMs.removeAll()
    self.lastTapUpMs.removeAll()
    self.lastTapUpToken.removeAll()
    self.chordedTapTokens.removeAll()
    self.latchedDoubleTriggers.removeAll()
    self.suppressedMouseButtons.removeAll()
    self.suppressedKeyCodes.removeAll()
    self.compiledTriggers = nextCompiled
    self.testMode = nextTestMode
  }

  func handleEvent(proxy: CGEventTapProxy, type: CGEventType, event: CGEvent) -> Unmanaged<CGEvent>? {
    // Ignore our own synthetic Cmd+V paste events so we never cancel back-to-back dictations
    // or corrupt modifier/double-tap state.
    if event.getIntegerValueField(.eventSourceUserData) == syntheticEventMarker {
      return Unmanaged.passUnretained(event)
    }

    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
      if let tap = eventTap {
        CGEvent.tapEnable(tap: tap, enable: true)
      }
      let ts = nowMs()
      heldKeys.removeAll()
      heldMouseButtons.removeAll()
      abortedTriggers.removeAll()
      suppressedKeyCodes.removeAll()
      suppressedMouseButtons.removeAll()
      lastTapDownMs.removeAll()
      lastTapUpMs.removeAll()
      lastTapUpToken.removeAll()
      chordedTapTokens.removeAll()
      latchedDoubleTriggers.removeAll()
      capsLockStatelessDown = false
      if !activeTriggers.isEmpty {
        let stuck = activeTriggers
        activeTriggers.removeAll()
        for (raw, role) in stuck {
          emitTriggerEvent(action: "cancel", trigger: raw, role: role, timestamp: ts)
        }
      }
      lastCapsLockFlag = CGEventSource.flagsState(.combinedSessionState).contains(.maskAlphaShift)
      return Unmanaged.passUnretained(event)
    }

    switch type {
    case .flagsChanged:
      return handleFlagsChanged(event)
    case .keyDown:
      return handleKeyEvent(event, isDown: true)
    case .keyUp:
      return handleKeyEvent(event, isDown: false)
    case .otherMouseDown:
      return handleMouseEvent(event, isDown: true)
    case .otherMouseUp:
      return handleMouseEvent(event, isDown: false)
    default:
      return Unmanaged.passUnretained(event)
    }
  }

  private func handleFlagsChanged(_ event: CGEvent) -> Unmanaged<CGEvent>? {
    let keyCode = Int(event.getIntegerValueField(.keyboardEventKeycode))
    let flags = event.flags
    let rawFlags = flags.rawValue
    let ts = nowMs()

    let activeKeyName: String? = modifierKeyCodes.contains(keyCode) ? keyCodeToName[keyCode] : nil

    // Reconcile any OTHER stale modifiers whose generic flags are no longer active,
    // excluding `activeKeyName` so this event computes an accurate `wasDown` transition.
    reconcileStaleModifiers(
      flags: flags,
      rawFlags: rawFlags,
      timestamp: ts,
      excludingKeyName: activeKeyName
    )

    // Clear ghost non-modifier keys whose keyUp was dropped (e.g. during Secure Input)
    // once no chord modifiers are held and no non-modifier key was pressed in the last 3s.
    let chordModifierMask: CGEventFlags = [
      .maskControl,
      .maskAlternate,
      .maskCommand,
      .maskShift,
      .maskSecondaryFn,
    ]
    let noModifiersHeld = rawFlags == 0 || flags.intersection(chordModifierMask).isEmpty
    if noModifiersHeld && (lastNonModifierKeyDownAtMs == 0 || ts - lastNonModifierKeyDownAtMs >= 3000) {
      clearGhostNonModifierKeys(timestamp: ts)
    }

    guard let keyName = activeKeyName else {
      return Unmanaged.passUnretained(event)
    }

    if keyCode == 57 {
      handleCapsLockFlagsChanged(flags: flags, rawFlags: rawFlags, timestamp: ts)
      return Unmanaged.passUnretained(event)
    }

    let wasDown = heldKeys.contains(keyName)
    let isDown = resolveModifierDownState(keyCode: keyCode, rawFlags: rawFlags, flags: flags, wasDown: wasDown)

    if isDown == wasDown {
      return Unmanaged.passUnretained(event)
    }

    if isDown {
      heldKeys.insert(keyName)
    } else {
      heldKeys.remove(keyName)
    }

    processInputTransition(
      kind: "key",
      action: isDown ? "down" : "up",
      tokenName: keyName,
      keyCode: keyCode,
      buttonNumber: nil,
      timestamp: ts
    )

    return Unmanaged.passUnretained(event)
  }

  private func handleCapsLockFlagsChanged(flags: CGEventFlags, rawFlags: UInt64, timestamp: Int64) {
    let statelessOn = (rawFlags & nxAnyAlphaShiftStatelessMask) != 0
    let alphaShiftOn = flags.contains(.maskAlphaShift)

    // 1. Stateless CapsLock mode (macOS reports physical press/release via stateless bits).
    if statelessOn || capsLockStatelessDown {
      lastCapsLockFlag = alphaShiftOn
      if statelessOn && !capsLockStatelessDown {
        capsLockStatelessDown = true
        if heldKeys.insert("CapsLock").inserted {
          processInputTransition(
            kind: "key",
            action: "down",
            tokenName: "CapsLock",
            keyCode: 57,
            buttonNumber: nil,
            timestamp: timestamp
          )
        }
      } else if !statelessOn && capsLockStatelessDown {
        capsLockStatelessDown = false
        if heldKeys.remove("CapsLock") != nil {
          processInputTransition(
            kind: "key",
            action: "up",
            tokenName: "CapsLock",
            keyCode: 57,
            buttonNumber: nil,
            timestamp: timestamp
          )
        }
      }
      return
    }

    // 2. Standard macOS latching CapsLock: `.maskAlphaShift` flips on each press and stays latched
    // on release. Emit a clean momentary press+release edge on each toggle transition so CapsLock
    // never stays permanently stuck active after release.
    if alphaShiftOn != lastCapsLockFlag {
      lastCapsLockFlag = alphaShiftOn
      heldKeys.insert("CapsLock")
      processInputTransition(
        kind: "key",
        action: "down",
        tokenName: "CapsLock",
        keyCode: 57,
        buttonNumber: nil,
        timestamp: timestamp
      )
      heldKeys.remove("CapsLock")
      processInputTransition(
        kind: "key",
        action: "up",
        tokenName: "CapsLock",
        keyCode: 57,
        buttonNumber: nil,
        timestamp: timestamp
      )
      return
    }

    // Defensive cleanup if a duplicate unchanged flagsChanged arrives while CapsLock was held.
    if heldKeys.remove("CapsLock") != nil {
      processInputTransition(
        kind: "key",
        action: "up",
        tokenName: "CapsLock",
        keyCode: 57,
        buttonNumber: nil,
        timestamp: timestamp
      )
    }
  }

  private func handleKeyEvent(_ event: CGEvent, isDown: Bool) -> Unmanaged<CGEvent>? {
    let keyCode = Int(event.getIntegerValueField(.keyboardEventKeycode))
    let ts = nowMs()
    if isDown && !modifierKeyCodes.contains(keyCode) {
      lastNonModifierKeyDownAtMs = ts
    }

    let isAutoRepeat = isDown && event.getIntegerValueField(.keyboardEventAutorepeat) != 0
    if isAutoRepeat {
      if !testMode && suppressedKeyCodes.contains(keyCode) {
        return nil
      }
      return Unmanaged.passUnretained(event)
    }

    reconcileStaleModifiers(flags: event.flags, rawFlags: event.flags.rawValue, timestamp: ts)

    let keyName = keyCodeToName[keyCode] ?? "Key\(keyCode)"

    if isDown {
      if heldKeys.contains(keyName) {
        return Unmanaged.passUnretained(event)
      }
      heldKeys.insert(keyName)
    } else {
      heldKeys.remove(keyName)
    }

    let triggeredOrAffected = processInputTransition(
      kind: "key",
      action: isDown ? "down" : "up",
      tokenName: keyName,
      keyCode: keyCode,
      buttonNumber: nil,
      timestamp: ts
    )

    if !testMode {
      if isDown {
        if triggeredOrAffected {
          suppressedKeyCodes.insert(keyCode)
          return nil
        }
      } else if suppressedKeyCodes.remove(keyCode) != nil {
        return nil
      }
    }

    return Unmanaged.passUnretained(event)
  }

  private func handleMouseEvent(_ event: CGEvent, isDown: Bool) -> Unmanaged<CGEvent>? {
    let buttonNumber = Int(event.getIntegerValueField(.mouseEventButtonNumber))
    guard let buttonName = mouseButtonName(for: buttonNumber) else {
      return Unmanaged.passUnretained(event)
    }

    let ts = nowMs()
    reconcileStaleModifiers(flags: event.flags, rawFlags: event.flags.rawValue, timestamp: ts)

    if isDown {
      heldMouseButtons.insert(buttonName)
    } else {
      heldMouseButtons.remove(buttonName)
    }

    let triggeredOrAffected = processInputTransition(
      kind: "mouse",
      action: isDown ? "down" : "up",
      tokenName: buttonName,
      keyCode: nil,
      buttonNumber: buttonNumber,
      timestamp: ts
    )

    if testMode {
      // Suppress MouseMiddle (buttonNumber == 2) and ALL mouse side buttons (buttonNumber >= 3:
      // Mouse4..Mouse16 including MX Master Back/Forward/Thumb) in testMode so testing never
      // triggers stray DOM auxclick or browser Back/Forward.
      let isAuxOrSideButton = buttonNumber >= 2
      if isDown {
        if isAuxOrSideButton {
          suppressedMouseButtons.insert(buttonNumber)
          return nil
        }
      } else {
        if suppressedMouseButtons.remove(buttonNumber) != nil || isAuxOrSideButton {
          return nil
        }
      }
      return Unmanaged.passUnretained(event)
    }

    if isDown {
      let shouldSuppress =
        triggeredOrAffected || isMouseButtonBoundForCurrentHold(buttonName: buttonName)
      if shouldSuppress {
        suppressedMouseButtons.insert(buttonNumber)
        return nil
      }
    } else {
      if suppressedMouseButtons.remove(buttonNumber) != nil {
        return nil
      }
      if triggeredOrAffected {
        return nil
      }
    }

    return Unmanaged.passUnretained(event)
  }

  /// Processes a state change, emitting `input` and/or `trigger` events.
  /// Returns true if any bound trigger activated or deactivated on this event.
  @discardableResult
  private func processInputTransition(
    kind: String,
    action: String,
    tokenName: String,
    keyCode: Int?,
    buttonNumber: Int?,
    timestamp: Int64
  ) -> Bool {
    let allHeld = currentHeldSet()
    let sortedHeld = sortHeldTokens(allHeld)
    let inputTriggerString = formatInputTrigger(action: action, tokenName: tokenName, sortedHeld: sortedHeld)

    if testMode {
      emitInputEvent(
        kind: kind,
        action: action,
        trigger: inputTriggerString,
        held: sortedHeld,
        keyCode: keyCode,
        buttonNumber: buttonNumber,
        timestamp: timestamp
      )
      return false
    }

    var matchedAnyTrigger = false

    // 0. Clear aborted status once a previously aborted trigger's required tokens are released.
    if !abortedTriggers.isEmpty {
      for compiled in compiledTriggers {
        if abortedTriggers.contains(compiled.raw) && !compiled.isStillHeld(held: allHeld) {
          abortedTriggers.remove(compiled.raw)
        }
      }
    }

    // 0a. Track quick-tap timestamps for Double<Token> triggers and invalidate chords (e.g. Ctrl+C).
    // Normalize left/right modifier keys to canonical base ("Ctrl", "Alt", "Cmd", "Shift") so
    // Left+Right Control double-taps smoothly, while preserving raw token for sided triggers.
    let tapKey = canonicalTapKey(for: tokenName)
    let prevTapUpAt = lastTapUpMs[tapKey]
    let prevTapUpRawToken = lastTapUpToken[tapKey]
    if action == "down" {
      if tokenName == "Escape" && !latchedDoubleTriggers.isEmpty {
        latchedDoubleTriggers.removeAll()
      }
      let otherHeld = allHeld.filter { $0 != tokenName && $0 != "CapsLock" }
      if !otherHeld.isEmpty {
        for heldTok in otherHeld {
          chordedTapTokens.insert(canonicalTapKey(for: heldTok))
        }
        chordedTapTokens.insert(tapKey)
        lastTapUpMs.removeAll()
        lastTapUpToken.removeAll()
      } else {
        // Clear stale tap history for any OTHER key/button pressed prior to this token.
        if !lastTapUpMs.isEmpty {
          let keptMs = lastTapUpMs[tapKey]
          let keptTok = lastTapUpToken[tapKey]
          lastTapUpMs.removeAll()
          lastTapUpToken.removeAll()
          if let keptMs = keptMs, let keptTok = keptTok {
            lastTapUpMs[tapKey] = keptMs
            lastTapUpToken[tapKey] = keptTok
          }
        }
      }
      lastTapDownMs[tapKey] = timestamp
    } else {
      let wasChorded = chordedTapTokens.remove(tapKey) != nil
      if let downAt = lastTapDownMs.removeValue(forKey: tapKey),
        !wasChorded,
        timestamp >= downAt,
        (timestamp - downAt) < 320
      {
        lastTapUpMs[tapKey] = timestamp
        lastTapUpToken[tapKey] = tokenName
      } else {
        lastTapUpMs.removeValue(forKey: tapKey)
        lastTapUpToken.removeValue(forKey: tapKey)
      }
    }

    // 0b. If a standalone-modifier / modifier-only dictate trigger (e.g. Control, Alt, RightAlt,
    // Fn, Command, Shift) is active and ANY non-trigger key is pressed (e.g. Ctrl+C, Ctrl+Tab,
    // Ctrl+Arrow), immediately cancel that trigger and mark it aborted until released so `up`
    // does not fire a stop and the chord key passes through unsuppressed.
    if kind == "key" && action == "down" && modifierNameToKeyCode[tokenName] == nil {
      for compiled in compiledTriggers {
        if !compiled.isDoubleTap && activeTriggers[compiled.raw] == .dictate && compiled.isModifierOnly
          && !compiled.tokens.contains(where: { $0.matches(tokenName) })
        {
          activeTriggers.removeValue(forKey: compiled.raw)
          abortedTriggers.insert(compiled.raw)
          emitTriggerEvent(action: "cancel", trigger: compiled.raw, role: .dictate, timestamp: timestamp)
        }
      }
    }

    // 1. Deactivate any active triggers whose required tokens are no longer all held.
    for compiled in compiledTriggers {
      if let role = activeTriggers[compiled.raw], !compiled.isStillHeld(held: allHeld) {
        activeTriggers.removeValue(forKey: compiled.raw)
        emitTriggerEvent(action: "up", trigger: compiled.raw, role: role, timestamp: timestamp)
        matchedAnyTrigger = true
      }
    }

    // 2. Activate any inactive triggers satisfied on a "down" transition.
    if action == "down" {
      var handledByDoubleTrigger = false

      // 2a. Check Double<Token> triggers first:
      // - If already latched active for toggle dictation, a single press of <Token> cleanly stops it.
      // - Otherwise, if a quick tap (< 320ms) was released within 380ms, activate Double<Token>.
      for compiled in compiledTriggers where compiled.isDoubleTap {
        if activeTriggers[compiled.raw] != nil || abortedTriggers.contains(compiled.raw) {
          continue
        }
        if compiled.role == .send && hasActiveOrHeldDictateTrigger(held: allHeld) {
          continue
        }
        guard let firstToken = compiled.tokens.first,
          firstToken.matches(tokenName),
          compiled.matchesForActivation(held: allHeld)
        else {
          continue
        }

        if latchedDoubleTriggers.contains(compiled.raw) {
          latchedDoubleTriggers.remove(compiled.raw)
          activeTriggers[compiled.raw] = compiled.role
          lastTapUpMs.removeValue(forKey: tapKey)
          lastTapUpToken.removeValue(forKey: tapKey)
          chordedTapTokens.insert(tapKey)
          emitTriggerEvent(action: "down", trigger: compiled.raw, role: compiled.role, timestamp: timestamp)
          matchedAnyTrigger = true
          handledByDoubleTrigger = true
        } else if let prevUp = prevTapUpAt,
          let prevTok = prevTapUpRawToken,
          firstToken.matches(prevTok),
          timestamp >= prevUp,
          (timestamp - prevUp) <= 380
        {
          lastTapUpMs.removeValue(forKey: tapKey)
          lastTapUpToken.removeValue(forKey: tapKey)
          chordedTapTokens.insert(tapKey)
          activeTriggers[compiled.raw] = compiled.role
          if compiled.role == .dictate {
            latchedDoubleTriggers.insert(compiled.raw)
          }
          emitTriggerEvent(action: "down", trigger: compiled.raw, role: compiled.role, timestamp: timestamp)
          matchedAnyTrigger = true
          handledByDoubleTrigger = true
        }
      }

      // 2b. Regular single-press & chord triggers (skipped if a Double<Token> trigger consumed this press).
      if !handledByDoubleTrigger {
        for compiled in compiledTriggers where !compiled.isDoubleTap {
          if activeTriggers[compiled.raw] != nil || abortedTriggers.contains(compiled.raw) {
            continue
          }
          // Do not activate sendTriggers while any dictate trigger is currently active/held.
          if compiled.role == .send && hasActiveOrHeldDictateTrigger(held: allHeld) {
            continue
          }
          if compiled.matchesForActivation(held: allHeld) {
            activeTriggers[compiled.raw] = compiled.role
            emitTriggerEvent(action: "down", trigger: compiled.raw, role: compiled.role, timestamp: timestamp)
            matchedAnyTrigger = true
          }
        }
      }
    }

    // Emit the matching `input` payload whenever a bound trigger transitions.
    if matchedAnyTrigger {
      emitInputEvent(
        kind: kind,
        action: action,
        trigger: inputTriggerString,
        held: sortedHeld,
        keyCode: keyCode,
        buttonNumber: buttonNumber,
        timestamp: timestamp
      )
    }

    return matchedAnyTrigger
  }

  private func hasActiveOrHeldDictateTrigger(held: Set<String>) -> Bool {
    if activeTriggers.values.contains(.dictate) {
      return true
    }
    return compiledTriggers.contains { $0.role == .dictate && $0.isStillHeld(held: held) }
  }

  private func isMouseButtonBoundForCurrentHold(buttonName: String) -> Bool {
    let allHeld = currentHeldSet()
    for compiled in compiledTriggers {
      if compiled.mouseTokenNames.contains(buttonName) {
        if compiled.isSingleMouseButton || compiled.matchesForActivation(held: allHeld)
          || activeTriggers[compiled.raw] != nil
        {
          return true
        }
      }
    }
    return false
  }

  private func reconcileStaleModifiers(
    flags: CGEventFlags,
    rawFlags: UInt64,
    timestamp: Int64,
    excludingKeyName: String? = nil
  ) {
    var removedNames: [String] = []

    func maybeRemove(_ name: String) {
      if name == excludingKeyName {
        return
      }
      if heldKeys.remove(name) != nil {
        removedNames.append(name)
      }
    }

    if !flags.contains(.maskControl) {
      maybeRemove("Ctrl")
      maybeRemove("RightCtrl")
    }
    if !flags.contains(.maskAlternate) {
      maybeRemove("Alt")
      maybeRemove("RightAlt")
    }
    if !flags.contains(.maskCommand) {
      maybeRemove("Cmd")
      maybeRemove("RightCmd")
    }
    if !flags.contains(.maskShift) {
      maybeRemove("Shift")
      maybeRemove("RightShift")
    }
    if !flags.contains(.maskSecondaryFn) {
      maybeRemove("Fn")
    }
    if capsLockStatelessDown && (rawFlags & nxAnyAlphaShiftStatelessMask) == 0
      && excludingKeyName != "CapsLock"
    {
      capsLockStatelessDown = false
      maybeRemove("CapsLock")
    } else if excludingKeyName != "CapsLock" && !capsLockStatelessDown {
      lastCapsLockFlag = flags.contains(.maskAlphaShift)
    }

    guard !removedNames.isEmpty else {
      return
    }

    for name in removedNames {
      let tapKey = canonicalTapKey(for: name)
      lastTapDownMs.removeValue(forKey: tapKey)
      chordedTapTokens.remove(tapKey)
    }

    let allHeld = currentHeldSet()
    let sortedHeld = sortHeldTokens(allHeld)

    if testMode {
      for name in removedNames {
        emitInputEvent(
          kind: "key",
          action: "up",
          trigger: name,
          held: sortedHeld,
          keyCode: modifierNameToKeyCode[name],
          buttonNumber: nil,
          timestamp: timestamp
        )
      }
      return
    }

    if !abortedTriggers.isEmpty {
      for compiled in compiledTriggers {
        if abortedTriggers.contains(compiled.raw) && !compiled.isStillHeld(held: allHeld) {
          abortedTriggers.remove(compiled.raw)
        }
      }
    }

    if !activeTriggers.isEmpty {
      var deactivatedAny = false
      for compiled in compiledTriggers {
        if let role = activeTriggers[compiled.raw], !compiled.isStillHeld(held: allHeld) {
          activeTriggers.removeValue(forKey: compiled.raw)
          emitTriggerEvent(action: "up", trigger: compiled.raw, role: role, timestamp: timestamp)
          deactivatedAny = true
        }
      }
      if deactivatedAny {
        for name in removedNames {
          emitInputEvent(
            kind: "key",
            action: "up",
            trigger: name,
            held: sortedHeld,
            keyCode: modifierNameToKeyCode[name],
            buttonNumber: nil,
            timestamp: timestamp
          )
        }
      }
    }
  }

  private func clearGhostNonModifierKeys(timestamp: Int64) {
    let ghostKeys = heldKeys.filter { modifierNameToKeyCode[$0] == nil }
    guard !ghostKeys.isEmpty else {
      return
    }
    for ghost in ghostKeys {
      heldKeys.remove(ghost)
    }
    suppressedKeyCodes.removeAll()

    let allHeld = currentHeldSet()
    if !abortedTriggers.isEmpty {
      for compiled in compiledTriggers {
        if abortedTriggers.contains(compiled.raw) && !compiled.isStillHeld(held: allHeld) {
          abortedTriggers.remove(compiled.raw)
        }
      }
    }
    if !activeTriggers.isEmpty {
      for compiled in compiledTriggers {
        if let role = activeTriggers[compiled.raw], !compiled.isStillHeld(held: allHeld) {
          activeTriggers.removeValue(forKey: compiled.raw)
          emitTriggerEvent(action: "cancel", trigger: compiled.raw, role: role, timestamp: timestamp)
        }
      }
    }
  }

  private func resolveModifierDownState(
    keyCode: Int,
    rawFlags: UInt64,
    flags: CGEventFlags,
    wasDown: Bool
  ) -> Bool {
    switch keyCode {
    case 63: // Fn
      return flags.contains(.maskSecondaryFn)
    case 57: // CapsLock
      return flags.contains(.maskAlphaShift)
    case 59: // Left Ctrl
      return resolveSidedModifier(
        genericOn: flags.contains(.maskControl),
        rawFlags: rawFlags,
        selfMask: nxDeviceLCtlMask,
        pairMask: nxDeviceLCtlMask | nxDeviceRCtlMask,
        wasDown: wasDown
      )
    case 62: // Right Ctrl
      return resolveSidedModifier(
        genericOn: flags.contains(.maskControl),
        rawFlags: rawFlags,
        selfMask: nxDeviceRCtlMask,
        pairMask: nxDeviceLCtlMask | nxDeviceRCtlMask,
        wasDown: wasDown
      )
    case 58: // Left Alt / Option
      return resolveSidedModifier(
        genericOn: flags.contains(.maskAlternate),
        rawFlags: rawFlags,
        selfMask: nxDeviceLAltMask,
        pairMask: nxDeviceLAltMask | nxDeviceRAltMask,
        wasDown: wasDown
      )
    case 61: // Right Alt / Option
      return resolveSidedModifier(
        genericOn: flags.contains(.maskAlternate),
        rawFlags: rawFlags,
        selfMask: nxDeviceRAltMask,
        pairMask: nxDeviceLAltMask | nxDeviceRAltMask,
        wasDown: wasDown
      )
    case 55: // Left Cmd
      return resolveSidedModifier(
        genericOn: flags.contains(.maskCommand),
        rawFlags: rawFlags,
        selfMask: nxDeviceLCmdMask,
        pairMask: nxDeviceLCmdMask | nxDeviceRCmdMask,
        wasDown: wasDown
      )
    case 54: // Right Cmd
      return resolveSidedModifier(
        genericOn: flags.contains(.maskCommand),
        rawFlags: rawFlags,
        selfMask: nxDeviceRCmdMask,
        pairMask: nxDeviceLCmdMask | nxDeviceRCmdMask,
        wasDown: wasDown
      )
    case 56: // Left Shift
      return resolveSidedModifier(
        genericOn: flags.contains(.maskShift),
        rawFlags: rawFlags,
        selfMask: nxDeviceLShiftMask,
        pairMask: nxDeviceLShiftMask | nxDeviceRShiftMask,
        wasDown: wasDown
      )
    case 60: // Right Shift
      return resolveSidedModifier(
        genericOn: flags.contains(.maskShift),
        rawFlags: rawFlags,
        selfMask: nxDeviceRShiftMask,
        pairMask: nxDeviceLShiftMask | nxDeviceRShiftMask,
        wasDown: wasDown
      )
    default:
      return !wasDown
    }
  }

  private func resolveSidedModifier(
    genericOn: Bool,
    rawFlags: UInt64,
    selfMask: UInt64,
    pairMask: UInt64,
    wasDown: Bool
  ) -> Bool {
    if !genericOn {
      return false
    }
    if (rawFlags & pairMask) != 0 {
      return (rawFlags & selfMask) != 0
    }
    // Fallback for keyboards/HID bridges that only populate the generic flag bit.
    return !wasDown
  }

  private func currentHeldSet() -> Set<String> {
    heldKeys.union(heldMouseButtons)
  }

  private func sortHeldTokens(_ tokens: Set<String>) -> [String] {
    tokens.sorted { lhs, rhs in
      let lIdx = modifierOrder.firstIndex(of: lhs)
      let rIdx = modifierOrder.firstIndex(of: rhs)
      switch (lIdx, rIdx) {
      case let (l?, r?):
        return l < r
      case (_?, nil):
        return true
      case (nil, _?):
        return false
      case (nil, nil):
        return lhs < rhs
      }
    }
  }

  private func formatInputTrigger(action: String, tokenName: String, sortedHeld: [String]) -> String {
    if action == "down" {
      let withoutCaps = sortedHeld.filter { $0 != "CapsLock" || tokenName == "CapsLock" }
      if !withoutCaps.isEmpty {
        return withoutCaps.joined(separator: "+")
      }
    }
    return tokenName
  }

  private func emitTriggerEvent(action: String, trigger: String, role: TriggerRole, timestamp: Int64) {
    emitJSON([
      "type": "trigger",
      "action": action,
      "trigger": trigger,
      "role": role.rawValue,
      "timestamp": timestamp,
    ])
  }

  private func emitInputEvent(
    kind: String,
    action: String,
    trigger: String,
    held: [String],
    keyCode: Int?,
    buttonNumber: Int?,
    timestamp: Int64
  ) {
    var payload: [String: Any] = [
      "type": "input",
      "kind": kind,
      "action": action,
      "trigger": trigger,
      "held": held,
      "timestamp": timestamp,
    ]
    if let keyCode = keyCode {
      payload["keyCode"] = keyCode
    }
    if let buttonNumber = buttonNumber {
      payload["buttonNumber"] = buttonNumber
    }
    emitJSON(payload)
  }
}

// MARK: - Stdin Command Reader

private func readFrontmostActiveContext() -> [String: Any] {
  var result: [String: Any] = [
    "appName": NSNull(),
    "bundleId": NSNull(),
    "processName": NSNull(),
    "pid": NSNull(),
    "windowTitle": NSNull(),
    "url": NSNull(),
    "focusedRole": NSNull(),
    "focusedSubrole": NSNull(),
    "isEditable": NSNull(),
    "valueSettable": NSNull(),
    "selectedText": NSNull(),
    "isSecureInput": false,
  ]

  guard let frontApp = NSWorkspace.shared.frontmostApplication else {
    return result
  }

  let pid = frontApp.processIdentifier
  result["pid"] = Int(pid)
  if let localizedName = frontApp.localizedName, !localizedName.isEmpty {
    result["appName"] = localizedName
  }
  if let bundleId = frontApp.bundleIdentifier, !bundleId.isEmpty {
    result["bundleId"] = bundleId
  }
  if let execName = frontApp.executableURL?.lastPathComponent, !execName.isEmpty {
    result["processName"] = execName
  }

  guard AXIsProcessTrusted() else {
    return result
  }

  let axApp = AXUIElementCreateApplication(pid)
  var focusedWinRef: CFTypeRef?
  if AXUIElementCopyAttributeValue(axApp, kAXFocusedWindowAttribute as CFString, &focusedWinRef) == .success,
    let winRef = focusedWinRef
  {
    let winElem = winRef as! AXUIElement
    var titleRef: CFTypeRef?
    if AXUIElementCopyAttributeValue(winElem, kAXTitleAttribute as CFString, &titleRef) == .success,
      let title = titleRef as? String, !title.isEmpty
    {
      result["windowTitle"] = title
    }
  }

  var focusedElemRef: CFTypeRef?
  if AXUIElementCopyAttributeValue(axApp, kAXFocusedUIElementAttribute as CFString, &focusedElemRef) == .success,
    let elemRef = focusedElemRef
  {
    let elem = elemRef as! AXUIElement
    var roleRef: CFTypeRef?
    if AXUIElementCopyAttributeValue(elem, kAXRoleAttribute as CFString, &roleRef) == .success,
      let role = roleRef as? String, !role.isEmpty
    {
      result["focusedRole"] = role
      if role == "AXSecureTextField" {
        result["isSecureInput"] = true
      }
    }
    var subroleRef: CFTypeRef?
    if AXUIElementCopyAttributeValue(elem, kAXSubroleAttribute as CFString, &subroleRef) == .success,
      let subrole = subroleRef as? String, !subrole.isEmpty
    {
      result["focusedSubrole"] = subrole
    }
    var settable = DarwinBoolean(false)
    if AXUIElementIsAttributeSettable(elem, kAXValueAttribute as CFString, &settable) == .success {
      result["valueSettable"] = settable.boolValue
    }
  }

  return result
}

private func startStdinReader(engine: InputEngine) {
  let queue = DispatchQueue(label: "com.openflow.input-helper.stdin", qos: .userInteractive)
  queue.async {
    while let line = readLine(strippingNewline: true) {
      let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
      if trimmed.isEmpty {
        continue
      }
      guard let data = trimmed.data(using: .utf8),
        let parsed = try? JSONSerialization.jsonObject(with: data, options: []),
        let dict = parsed as? [String: Any],
        let cmd = dict["cmd"] as? String
      else {
        continue
      }

      switch cmd {
      case "config":
        let triggers = dict["triggers"] as? [String]
        let sendTriggers = dict["sendTriggers"] as? [String]
        let testMode = dict["testMode"] as? Bool
        DispatchQueue.main.async {
          engine.applyConfig(triggers: triggers, sendTriggers: sendTriggers, testMode: testMode)
        }
      case "paste":
        let reqId = dict["id"] as? String ?? ""
        pasteDispatchQueue.async {
          let trusted = engine.canSuppress && AXIsProcessTrusted() && CGPreflightPostEventAccess()
          guard trusted else {
            emitJSON([
              "type": "paste-result",
              "id": reqId,
              "ok": false,
              "timestamp": nowMs(),
            ])
            return
          }
          let source = CGEventSource(stateID: .privateState)
          let keyDown = CGEvent(keyboardEventSource: source, virtualKey: 9, keyDown: true)
          let keyUp = CGEvent(keyboardEventSource: source, virtualKey: 9, keyDown: false)
          if let kd = keyDown, let ku = keyUp {
            kd.flags = .maskCommand
            ku.flags = .maskCommand
            kd.setIntegerValueField(.eventSourceUserData, value: syntheticEventMarker)
            ku.setIntegerValueField(.eventSourceUserData, value: syntheticEventMarker)
            kd.post(tap: .cghidEventTap)
            ku.post(tap: .cghidEventTap)
            emitJSON([
              "type": "paste-result",
              "id": reqId,
              "ok": true,
              "timestamp": nowMs(),
            ])
          } else {
            emitJSON([
              "type": "paste-result",
              "id": reqId,
              "ok": false,
              "timestamp": nowMs(),
            ])
          }
        }
      case "active-context":
        let reqId = dict["id"] as? String ?? ""
        contextDispatchQueue.async {
          let ctx = readFrontmostActiveContext()
          emitJSON([
            "type": "active-context-result",
            "id": reqId,
            "ok": true,
            "context": ctx,
            "timestamp": nowMs(),
          ])
        }
      case "ping":
        emitJSON([
          "type": "pong",
          "timestamp": nowMs(),
        ])
      case "quit", "stop", "exit":
        DispatchQueue.main.async {
          CFRunLoopStop(CFRunLoopGetMain())
        }
        return
      default:
        break
      }
    }

    // Stdin closed (parent exited): stop RunLoop so we never become an orphan process.
    DispatchQueue.main.async {
      CFRunLoopStop(CFRunLoopGetMain())
    }
  }
}

// MARK: - Entry Point

signal(SIGPIPE, SIG_IGN)
setvbuf(stdout, nil, _IOLBF, 0)

if CommandLine.arguments.contains("--check") {
  emitJSON([
    "type": "check",
    "ok": true,
    "arch": currentArch(),
  ])
  exit(0)
}

private let engine = InputEngine()

let eventMask: CGEventMask =
  (1 << CGEventType.keyDown.rawValue)
  | (1 << CGEventType.keyUp.rawValue)
  | (1 << CGEventType.flagsChanged.rawValue)
  | (1 << CGEventType.otherMouseDown.rawValue)
  | (1 << CGEventType.otherMouseUp.rawValue)

let tapCallback: CGEventTapCallBack = { proxy, type, event, userInfo in
  guard let userInfo = userInfo else {
    return Unmanaged.passUnretained(event)
  }
  let engine = Unmanaged<InputEngine>.fromOpaque(userInfo).takeUnretainedValue()
  return engine.handleEvent(proxy: proxy, type: type, event: event)
}

let userInfo = UnsafeMutableRawPointer(Unmanaged.passUnretained(engine).toOpaque())

var tap: CFMachPort? = CGEvent.tapCreate(
  tap: .cgSessionEventTap,
  place: .headInsertEventTap,
  options: .defaultTap,
  eventsOfInterest: eventMask,
  callback: tapCallback,
  userInfo: userInfo
)

var canSuppress = true
if tap == nil {
  canSuppress = false
  tap = CGEvent.tapCreate(
    tap: .cgSessionEventTap,
    place: .headInsertEventTap,
    options: .listenOnly,
    eventsOfInterest: eventMask,
    callback: tapCallback,
    userInfo: userInfo
  )
}

guard let activeTap = tap else {
  emitJSON([
    "type": "status",
    "ready": false,
    "reason": "accessibility_required",
  ])
  exit(0)
}

engine.eventTap = activeTap
engine.canSuppress = canSuppress

let runLoopSource = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, activeTap, 0)
CFRunLoopAddSource(CFRunLoopGetMain(), runLoopSource, .commonModes)
CGEvent.tapEnable(tap: activeTap, enable: true)

// Handle SIGINT / SIGTERM cleanly so stop() / dispose() exits with 0.
signal(SIGINT, SIG_IGN)
signal(SIGTERM, SIG_IGN)

let sigIntSource = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
sigIntSource.setEventHandler {
  CFRunLoopStop(CFRunLoopGetMain())
}
sigIntSource.resume()

let sigTermSource = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
sigTermSource.setEventHandler {
  CFRunLoopStop(CFRunLoopGetMain())
}
sigTermSource.resume()

emitJSON([
  "type": "status",
  "ready": true,
  "canSuppress": canSuppress,
  "mode": canSuppress ? "defaultTap" : "listenOnly",
])

startStdinReader(engine: engine)

CFRunLoopRun()

CGEvent.tapEnable(tap: activeTap, enable: false)
sigIntSource.cancel()
sigTermSource.cancel()
exit(0)
