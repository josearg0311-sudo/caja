# Interesados: privacidad y consentimiento

**Estado: borrador. No hay formulario y la página no recoge ningún dato.** Este texto no es asesoría legal. Debe revisarlo una persona con conocimiento de la Ley 29733, Ley de Protección de Datos Personales, y de su reglamento, aprobado por el [Decreto Supremo 016-2024-JUS](https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus).

## Por qué está cerrado

Para pedir un correo o un teléfono hace falta decir antes quién es el responsable, para qué se usará, dónde se guarda y cómo se ejercen los derechos. Esos datos solo los puedes dar tú. No los inventé.

La página lo hace cumplir: el botón «Pedir acceso anticipado» aparece solo si se configuran **los dos** enlaces, el del formulario y el del aviso. Si falta uno, dice que las inscripciones no están abiertas y que falta el aviso.

Por el mismo motivo, la página tampoco invita a sincronizar ni enlaza a la aplicación, donde se puede crear una cuenta. Cuando la aplicación tenga su aviso aprobado, esa invitación se puede volver a poner.

## Lo que falta que decidas

- [ ] Responsable: nombre completo de la persona que responde por los datos.
- [ ] Domicilio o medio de contacto para solicitudes de privacidad.
- [ ] Herramienta del formulario y quién puede abrir las respuestas.
- [ ] País donde guarda los datos esa herramienta. Si es fuera del Perú, hay que decirlo.
- [ ] Plazo de conservación. Propuesta: hasta 30 días después de terminar la beta.
- [ ] Confirmar con la [Autoridad Nacional de Protección de Datos Personales](https://www.gob.pe/anpd) si corresponde inscribir el banco de datos, también cuando el responsable es una persona sin RUC.

- [ ] Qué se hace con los contactos al vencer el plazo: quién lo hace, en qué herramienta y cómo se comprueba.
- [ ] Cómo se atiende a quien pida ver, corregir o eliminar sus datos, retirar su consentimiento u oponerse a su uso.

**Sobre el borrado.** El borrador no promete borrar nada, porque todavía no existe una función ni un procedimiento para hacerlo, ni en los contactos ni en las cuentas de CAJA. Quitar la promesa no quita la obligación: la ley reconoce a las personas el derecho de pedir la supresión de sus datos. Por eso hay que definir y probar ese procedimiento **antes** de recoger el primer contacto, y completar con él los textos entre corchetes.

## Aviso de privacidad (borrador)

> **Cómo usamos tus datos en la beta de CAJA**
>
> **Responsable.** [NOMBRE COMPLETO], [DOMICILIO O CONTACTO].
>
> **Qué te pedimos.** Un nombre o apodo, un medio de contacto, tu modelo de celular y cómo llevas hoy tus gastos. Para la beta no te pedimos DNI, datos bancarios, ingresos ni deudas.
>
> **Para qué.** Para elegir a los participantes, ayudarte durante las pruebas y recibir tu opinión. Solo si lo aceptas aparte, también para avisarte del lanzamiento.
>
> **Es voluntario.** Si no das un medio de contacto, no podremos invitarte. No tiene ninguna otra consecuencia.
>
> **Dónde se guardan y quién los ve.** En [HERRAMIENTA], en [PAÍS]. Los ve únicamente [RESPONSABLE]. No los vendemos ni los compartimos con terceros para publicidad.
>
> **Por cuánto tiempo.** Hasta [PLAZO]. Después, [QUÉ SE HACE CON LOS DATOS, QUIÉN Y CÓMO].
>
> **Tus derechos.** La Ley 29733 te reconoce derechos sobre tus datos personales. Para ejercerlos, escribe a [CONTACTO]. [PROCEDIMIENTO Y PLAZO DE RESPUESTA]. Si consideras que no te atendimos bien, puedes reclamar ante la Autoridad Nacional de Protección de Datos Personales.
>
> Última actualización: [FECHA].

Lo que cada persona anota dentro de CAJA es otro tratamiento. La aplicación necesita su propio aviso de privacidad antes de la beta. Este texto no lo cubre.

## Formulario (estructura)

1. Nombre o apodo. Obligatorio.
2. ¿Cómo prefieres que te contactemos? Un solo medio, el que la persona elija. Obligatorio.
3. Celular: iPhone / Android. ¿También usas computadora? Sí / No.
4. ¿Cómo llevas hoy tus gastos? No los llevo / De memoria / Cuaderno / Excel / Otra aplicación.
5. ☐ Soy mayor de 18 años. Obligatoria, **sin marcar**.
6. ☐ Leí el aviso de privacidad y acepto que usen mis datos para el programa beta. Obligatoria, **sin marcar**, con enlace al aviso.
7. ☐ Quiero que me avisen del lanzamiento de CAJA. **Opcional y sin marcar.** Negarse no afecta la beta.

Sin campos abiertos que inviten a contar montos o deudas. Conserva la fecha de aceptación y la versión del aviso.

## Cómo activarlo

Con el aviso aprobado y publicado en una dirección `https`, completa en `presentacion/index.html`:

```html
<div id="acceso" data-formulario="https://…" data-privacidad="https://…">
```

Después de publicarlo, comprueba en el celular que aparece «Pedir acceso anticipado» y que el aviso abre.
