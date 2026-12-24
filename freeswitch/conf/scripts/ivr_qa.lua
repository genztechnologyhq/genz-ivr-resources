-- ivr_qa.lua — 3-question Q&A IVR for FreeSWITCH (mod_lua)
--
-- The whole trick: playAndGetDigits() plays a prompt, listens for
-- keypresses, validates them against a regex, retries on bad input,
-- and returns the digits. Call it once per question, in a loop.
--
-- Sound files live in /usr/share/freeswitch/sounds/ivr/ (mounted
-- from ./sounds in docker-compose). "ivr/q1.wav" resolves via
-- sound_prefix=/usr/share/freeswitch/sounds.

local SOUND_DIR = "ivr/"
local OUT_CSV   = "/data/responses.csv"

-- Tunables: min/max digits, tries, timeout ms, terminator keys, regex.
local MIN_D, MAX_D, TRIES, TIMEOUT, TERM = 1, 1, 3, 8000, "#"

session:answer()
session:sleep(500)

local function ask(file, regex, var_name, min_d, max_d)
  if not session:ready() then return nil end
  -- Run the real dialplan app through session:execute(). Same
  -- application as the XML dialplan, just invoked from Lua.
  -- Args: min max tries timeout terminators file invalid_file var regex
  local data = string.format("%d %d %d %d %s %s %s %s %s",
      min_d or MIN_D, max_d or MAX_D, TRIES, TIMEOUT, TERM,
      SOUND_DIR .. file, SOUND_DIR .. "invalid.wav",
      var_name, regex)
  freeswitch.consoleLog("info", "IVR ask -> " .. data .. "\n")
  session:execute("play_and_get_digits", data)
  local v = session:getVariable(var_name)
  freeswitch.consoleLog("info",
      "IVR ask " .. file .. " -> var=" .. tostring(v) .. "\n")
  return v
end

local answers = {}

-- Q1: rating 1-5
answers.q1 = ask("q1.wav", "^[1-5]$", "answer_q1")

-- Q2: yes/no -> 1 or 2
answers.q2 = ask("q2.wav", "^[12]$", "answer_q2")

-- Q3: 4-digit code
answers.q3 = ask("q3.wav", "^[0-9][0-9][0-9][0-9]$", "answer_q3", 4, 4)

-- Caller hung up mid-survey? Bail before writing anything.
if session:ready() then
  local caller = session:getVariable("caller_id_number") or "unknown"
  local f = io.open(OUT_CSV, "a")
  if f then
    f:write(string.format("%s,%s,%s,%s\n",
        caller, answers.q1 or "", answers.q2 or "", answers.q3 or ""))
    f:close()
    freeswitch.consoleLog("info", "IVR response saved: " .. caller .. "\n")
  else
    freeswitch.consoleLog("err", "IVR: could not open " .. OUT_CSV .. "\n")
  end
  session:streamFile(SOUND_DIR .. "thanks.wav")
end

session:hangup()
