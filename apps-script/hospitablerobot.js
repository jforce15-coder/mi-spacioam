/* Actualizar las reservas desde el Hub (Juan, 9-dic-2026: «¿Puedes poner la hoja al día tú?»). Es el mismo botón ↻ de
   la barra de arriba (sa_hospitableSync: trae las reservas de Hospitable de los últimos 90 días a DATABASE, en segundo
   plano), pero lo puede pedir el robot del Hub, así Alma o Claude lo corren cuando Juan lo pide, sin esperar a las 6:00.
   Acción «hospitableRobot»: op «sincronizar» lo lanza, op «estado» dice cómo va. Solo el administrador principal o el
   robot (esRobot_, sesion.js); nadie más. .github/hospitable-robot.js lo prueba con dobles. */
function hospitableRobotOp_(body, ses) {
  body = body || {};
  var principal = String((ses && ses.apps && ses.apps.mi) || '') === 'admin_principal';
  if (!principal && !esRobot_(body)) return { ok: false, error: 'unauthorized' };
  var op = String(body.op || 'sincronizar');
  if (op === 'estado') return sa_hospitableStatus();
  if (op === 'sincronizar') return sa_hospitableSync();
  return { ok: false, error: 'op desconocida: usa sincronizar o estado' };
}
