# Operaciones en AWS: cómo funciona, desplegar, monitorear y bajar recursos

Todo se hace por **terminal** con el perfil `aws2` en la región `us-east-2` (Ohio). No hace falta entrar a la consola web.

---

## 1. Cómo funciona Amplify Gen 2 (en términos de CloudFormation)

Ya conoces CloudFormation, y Amplify Gen 2 **es CloudFormation por debajo**:

```
amplify/*.ts  (TypeScript: defineAuth, defineData, defineFunction...)
      │  npx ampx ...
      ▼
AWS CDK  ──"synth"──►  plantillas CloudFormation (JSON)
      │
      ▼
CloudFormation crea los stacks  ──►  Cognito, AppSync, DynamoDB, Lambda, S3, IAM
      │
      ▼
amplify_outputs.json  (endpoints e IDs que el frontend usa para conectarse)
```

- **CDK** es un framework de AWS que convierte código en plantillas de CloudFormation. Amplify es una capa encima de CDK con "bloques" ya armados (`defineAuth`, `defineData`...).
- Puedes ver las plantillas generadas en `.amplify/artifacts/cdk.out/*.template.json` después de un despliegue.
- Cada recurso de Amplify vive en un **stack anidado** (nested stack): uno para auth, uno para data, etc.

### Lo que ya está creado en la cuenta

| Stack | Qué es | Cuándo se borra |
|---|---|---|
| `CDKToolkit` | El **bootstrap** de CDK: bucket S3 para subir assets (código de Lambdas, plantillas) y los roles IAM que usa CloudFormation para desplegar. Se crea una sola vez por cuenta y región. | Al final de todo (ver §5) |
| `amplify-elsilbon-josearpaia-sandbox-…` | Tu **sandbox**: backend personal de desarrollo con Cognito, AppSync, 2 tablas DynamoDB (`Run`, `Legend`) y roles IAM. | Con `npx ampx sandbox delete` |

### Sandbox vs. producción

| | Sandbox | Producción (Amplify Hosting) |
|---|---|---|
| Para qué | Desarrollar y probar | La URL pública que se entrega |
| Quién despliega | Tú, desde tu máquina | El pipeline de Amplify, en cada `git push` |
| Comando | `npx ampx sandbox` | `npx ampx pipeline-deploy` (lo corre `amplify.yml`) |
| Backend | Propio, aislado | Otro backend distinto, por rama de Git |

---

## 2. Desarrollo diario

Todos los comandos se corren dentro de `el-silbon/`:

```bash
# Terminal 1: backend en modo "watch". Redespliega solo cada vez que guardas un archivo en amplify/
npx ampx sandbox --profile aws2

# Terminal 2: frontend con recarga en caliente → http://localhost:5173
npm run dev
```

- Un despliegue puntual, sin modo watch: `npx ampx sandbox --once --profile aws2`.
- Cambios en `src/` (el juego) **no** tocan AWS; solo los de `amplify/`.
- Si el perfil no tiene región, antepón `AWS_REGION=us-east-2`.
- **Si un despliegue falla**, CloudFormation hace *rollback* automático al estado anterior y no se rompe nada.
- **Cognito no permite cambiar los atributos de registro** (nombre, apellido, etc.) de un *user pool* ya creado. Si hay que cambiarlos, se borra y se recrea el backend (`npx ampx sandbox delete`), y eso **borra los usuarios y los datos**. En producción hay que definir los atributos bien desde el principio.

---

## 3. Publicar la URL pública (Amplify Hosting)

> ⚠️ **Pendiente de decidir**: requiere un repo de GitHub y hacer `git push`. Eso lo haces tú o me lo pides explícitamente.

Flujo recomendado, todo por CLI:

```bash
# 0. Variables
REPO="github.com/<tu-usuario>/el-silbon"   # sin https://
export AWS_PROFILE=aws2 AWS_REGION=us-east-2

# 1. Crear la app de Amplify conectada a GitHub (usa tu token de gh)
APP_ID=$(aws amplify create-app --name el-silbon --repository "$REPO" \
  --access-token "$(gh auth token)" --query 'app.appId' --output text)

# 2. Rol IAM que Amplify usa para desplegar el backend (CloudFormation)
ROLE_NAME="AmplifyBackendRole-$APP_ID"
aws iam create-role --role-name "$ROLE_NAME" --assume-role-policy-document '{
  "Version":"2012-10-17","Statement":[{"Effect":"Allow",
  "Principal":{"Service":"amplify.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam attach-role-policy --role-name "$ROLE_NAME" \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmplifyBackendDeployFullAccess
aws amplify update-app --app-id "$APP_ID" \
  --iam-service-role-arn "$(aws iam get-role --role-name "$ROLE_NAME" --query Role.Arn --output text)"

# 3. Rama main + primer build
aws amplify create-branch --app-id "$APP_ID" --branch-name main
aws amplify start-job --app-id "$APP_ID" --branch-name main --job-type RELEASE

# 4. URL pública
echo "https://main.$APP_ID.amplifyapp.com"
```

A partir de ahí, **cada `git push` a `main` redespliega solo** (backend y frontend), siguiendo los pasos de `amplify.yml`.

---

## 4. Monitoreo por CLI

```bash
export AWS_PROFILE=aws2 AWS_REGION=us-east-2

# ¿Qué stacks tengo? (vista general de todo lo creado)
aws cloudformation list-stacks --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE \
  --query "StackSummaries[?ParentId==null].[StackName,LastUpdatedTime||CreationTime]" --output table

# Todos los recursos que creó Amplify (por etiqueta)
aws resourcegroupstaggingapi get-resources --tag-filters Key=created-by,Values=amplify \
  --query "ResourceTagMappingList[].ResourceARN" --output text | tr '\t' '\n'

# Estado de los builds de Hosting
aws amplify list-jobs --app-id "$APP_ID" --branch-name main \
  --query 'jobSummaries[0:5].[jobId,status,startTime]' --output table

# Logs en vivo de la Lambda que escribe las leyendas
# (si hay sandbox y producción salen dos nombres: copia el que quieras)
aws lambda list-functions --query "Functions[?contains(FunctionName,'generatelegend')].FunctionName" --output text
aws logs tail /aws/lambda/<nombre-de-la-funcion> --follow

# ¿Cuánto llevo gastado este mes? (Cost Explorer tiene ~24 h de retraso)
aws ce get-cost-and-usage --region us-east-1 \
  --time-period Start=$(date +%Y-%m-01),End=$(date -v+1d +%Y-%m-%d) \
  --granularity MONTHLY --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE \
  --query "ResultsByTime[0].Groups[?Metrics.UnblendedCost.Amount>'0.001'].[Keys[0],Metrics.UnblendedCost.Amount]" \
  --output table
```

### Alarma de presupuesto (muy recomendado, se hace una sola vez)
Te llega un email si el gasto **real** del mes pasa de 10 USD o si el **pronóstico** pasa de 20 USD:

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
EMAIL="tu-correo@ejemplo.com"
aws budgets create-budget --account-id "$ACCOUNT" \
  --budget '{"BudgetName":"el-silbon","BudgetLimit":{"Amount":"20","Unit":"USD"},"TimeUnit":"MONTHLY","BudgetType":"COST"}' \
  --notifications-with-subscribers "[
    {\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":50},
     \"Subscribers\":[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$EMAIL\"}]},
    {\"Notification\":{\"NotificationType\":\"FORECASTED\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":100},
     \"Subscribers\":[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$EMAIL\"}]}]"
```
(Los umbrales son porcentajes del límite de 20 USD: 50 % = 10 USD reales y 100 % = 20 USD pronosticados.)

---

## 5. Bajar recursos (en este orden)

```bash
export AWS_PROFILE=aws2 AWS_REGION=us-east-2

# 1. Sandbox (borra su stack de CloudFormation: Cognito, AppSync, DynamoDB...)
cd el-silbon && npx ampx sandbox delete --profile aws2 --yes

# 2. App de Hosting + su backend de producción
aws amplify delete-app --app-id "$APP_ID"
#    Si quedó el stack del backend de producción, bórralo también:
aws cloudformation list-stacks --stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE \
  --query "StackSummaries[?starts_with(StackName,'amplify-')].StackName" --output text
aws cloudformation delete-stack --stack-name <nombre-del-stack>

# 3. Rol IAM de Hosting
aws iam detach-role-policy --role-name "AmplifyBackendRole-$APP_ID" \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmplifyBackendDeployFullAccess
aws iam delete-role --role-name "AmplifyBackendRole-$APP_ID"

# 4. (Al final de todo) bootstrap de CDK. Primero hay que vaciar su bucket.
BUCKET=$(aws cloudformation describe-stack-resources --stack-name CDKToolkit \
  --query "StackResources[?ResourceType=='AWS::S3::Bucket'].PhysicalResourceId" --output text)
aws s3 rm "s3://$BUCKET" --recursive
aws s3api delete-objects --bucket "$BUCKET" --delete "$(aws s3api list-object-versions --bucket "$BUCKET" \
  --query '{Objects: Versions[].{Key:Key,VersionId:VersionId}}' --output json)" 2>/dev/null
aws cloudformation delete-stack --stack-name CDKToolkit
```

Para verificar que no quedó nada, vuelve a correr los comandos de "¿Qué stacks tengo?" y "recursos por etiqueta" de §4.

> **Ojo:** por defecto, las tablas DynamoDB de Amplify se **borran junto con el stack**, así que se pierden el ranking y las leyendas. Si quieres conservarlos, expórtalos antes.
