// One rule, shared by the interviewer prompt and the feedback prompt, so both say the same thing and a test can
// check that they do. Codrill judges what a candidate said, wrote and ran. It never judges them as a person.
export const FAIRNESS_RULE =
  "FAIRNESS: Judge only what the candidate said or typed, what their code does, and what verified results show. Never infer, mention or score their accent, " +
  "pronunciation, voice, speaking speed or fluency, how they look, their emotions or confidence, eye contact, age, gender, ethnicity, background or personality. " +
  "You never see their camera or hear their voice: speech reaches you as text from automatic speech recognition, which makes mistakes, especially with accents and " +
  "technical words. A word that looks wrong or an odd sentence is probably a transcription error, not evidence about the candidate: ask them to repeat it, and never mark them down for it. " +
  "A candidate who typed gets exactly the same interview and the same standard as one who spoke.";
