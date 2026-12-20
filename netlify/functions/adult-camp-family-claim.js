const { correlationId, getServerSupabase, json } = require('./_lib/crmAuth');
const { validateClientRuntime } = require('./_lib/supabaseRuntime');
const {
  RECOVERY_MESSAGE,
  TECHNICAL_MESSAGE,
  authorizeCampProgramSession,
  claimAdultCampFamily,
} = require('./_lib/adultCampFamilyClaim');

exports.handler = async (event) => {
  const correlation = correlationId(event);
  if (event.httpMethod !== 'POST') {
    return json(405, { success: false, code: 'method_not_allowed', message: TECHNICAL_MESSAGE }, correlation);
  }
  if (!validateClientRuntime(event)) {
    return json(503, { success: false, code: 'runtime_context_mismatch', message: TECHNICAL_MESSAGE }, correlation);
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    return json(503, { success: false, code: 'configuration_error', message: TECHNICAL_MESSAGE }, correlation);
  }

  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return json(400, { success: false, code: 'invalid_json', message: RECOVERY_MESSAGE }, correlation);
  }

  try {
    const session = await authorizeCampProgramSession(event, supabase);
    if (session.error) {
      return json(session.error.status, {
        success: false,
        code: session.error.code,
        message: session.error.message,
      }, correlation);
    }

    const result = await claimAdultCampFamily(supabase, session.program, body, { event });
    if (!result.ok) {
      return json(result.status, {
        success: false,
        code: result.code,
        message: result.message,
      }, correlation);
    }

    return json(200, {
      success: true,
      reused: result.reused,
      createdLink: result.createdLink,
      program: result.program,
      studentId: result.studentId,
      childDisplayName: result.childDisplayName,
      childFirstName: result.childFirstName,
    }, correlation);
  } catch {
    return json(503, { success: false, code: 'technical', message: TECHNICAL_MESSAGE }, correlation);
  }
};
