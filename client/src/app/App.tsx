import Inicio from '../sala/PantallaInicio'
import SalaCreada, { Conectando } from '../sala/PantallaSalaCreada'
import { useConexion } from '../sala/use-conexion'
import SalaAbierta from './SalaAbierta'

export default function App() {
  const c = useConexion()

  if (c.pantalla === 'sala' && c.channel)
    return <SalaAbierta channel={c.channel} onSalir={c.salir} />
  if (c.pantalla === 'creada')
    return (
      <SalaCreada
        token={c.token}
        solicitud={c.solicitud}
        onAceptar={() => c.responder(true)}
        onRechazar={() => c.responder(false)}
        onCancelar={c.cancelar}
        onCrearOtro={c.crearOtro}
      />
    )
  if (c.pantalla === 'conectando')
    return (
      <Conectando
        estado={c.estado}
        onReintentar={c.reintentar}
        onCancelar={c.cancelar}
      />
    )
  return (
    <Inicio
      aviso={c.aviso}
      esperando={c.esperando}
      onCancelarEspera={c.cancelarUnion}
      onCrear={c.crear}
      onUnirse={c.entrar}
    />
  )
}
