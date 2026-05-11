# Proyecto 4 - Agente ER

Simulador de un agente de accion-reaccion que navega por un oceano virtual, detecta objetos contaminantes con analisis de 8 celdas, los bordea siguiendo su superficie y los elimina tras completar una inspeccion.

## Idea del agente

El agente `ER` trabaja bajo un esquema de accion-reaccion:

- Percibe las `8 celdas vecinas` alrededor de su posicion actual.
- Reacciona cambiando de estado de `busqueda` a `bordeo` cuando una celda vecina contiene un objeto.
- Rodea el objeto sobre su contorno real en la malla, sin atravesarlo.
- Calcula metricas basicas del objeto inspeccionado.
- Elimina el objeto y continua su recorrido.

## Sistema de produccion

El comportamiento del agente se implementa como un `Sistema de Produccion`:

- El agente observa su `vecindad de Moore`, es decir, las `8 celdas` que rodean su posicion.
- Con esa percepcion construye un `vector de estado` con etiquetas como `LIMPIA`, `RESIDUO`, `OBJETIVO` o `BORDE`.
- Luego compara ese vector con una `tabla de reglas` para decidir su accion.

Reglas principales de busqueda:

- `R1`: si una celda vecina contiene residuo, cambia de `busqueda` a `analisis`.
- `R2`: si la direccion de avance esta bloqueada, cambia a una direccion libre.
- `R3`: si las 8 celdas estan limpias, sigue su patron de busqueda.
- `R4`: si hay mezcla de espacios libres y obstaculos, avanza por la mejor celda libre disponible.

Reglas principales de analisis:

- `R5`: si el objetivo desaparece, vuelve a `busqueda`.
- `R6`: si pierde contacto con el objetivo, abandona el bordeo.
- `R7`: si existe una celda libre que mantiene contacto con el objetivo, sigue el contorno.
- `R8`: si no existe una trayectoria segura, interrumpe el analisis.

## Componentes del prototipo

- `index.html`: interfaz principal.
- `styles.css`: estilo del simulador.
- `app.js`: logica del oceano, malla de celdas, objetos rasterizados y comportamiento del agente.

## Interaccion

- Arrastra `Circulo` o `Rectangulo` desde la barra lateral hasta el oceano.
- Usa `Activar modo linea` para dibujar residuos lineales manualmente.
- El agente recorre el oceano celda por celda.
- Cada paso analiza las `8 celdas` vecinas.
- Cuando detecta un objeto, lo bordea una vez pegado a la superficie del residuo.
- Al terminar la vuelta, el objeto desaparece.

## Metricas actuales

- Circulo: area y perimetro.
- Rectangulo: area y perimetro.
- Linea: longitud como perimetro estimado.
- Nivel de contaminacion estimado: `Baja`, `Media` o `Alta`.

## Como ejecutar

Abre `index.html` en tu navegador.

## Siguientes mejoras sugeridas

1. Agregar una vista explicita de la matriz `3 x 3` que usa el agente para decidir.
2. Registrar estadisticas acumuladas de limpieza.
3. Agregar varios agentes colaborativos.
4. Diferenciar tipos de residuos con distintas prioridades.
5. Agregar aprendizaje o planificacion sobre prioridades de limpieza.
