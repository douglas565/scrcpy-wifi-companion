# Notas de implementação — F1

Divergências mínimas encontradas ao executar o contrato da F0:

1. **`androidx.core:core-ktx` 1.18.0 (lock dizia 1.19.1).**
   A 1.19.1 exige `compileSdk 37` e Android Gradle Plugin `9.1.0+` (AAR metadata), incompatível com o
   lock (`AGP 8.13.2`, `compileSdk 36`, Gradle 8.14.9). A 1.18.0 é a última que declara
   `minCompileSdk=36` / `minAndroidGradlePluginVersion=8.9.1`, mantendo o restante do lock intacto.
   Correção futura (fora da F1): subir AGP/Gradle/compileSdk juntos num PR próprio, como manda a ADR §5.5.

2. **`scripts.test` do desktop: `node --test "test/*.test.js"` (SPEC dizia `node --test test/`).**
   No Node 22.24.0 instalado, `node --test test/` trata o diretório como módulo e falha com
   `MODULE_NOT_FOUND`; o glob entre aspas é expandido pelo próprio Node (funciona em Linux e Windows).

3. **`desktop/vendor/` e `runs/` são gitignored** (SPEC §2/§10). As evidências de execução ficam em `runs/`
   (não versionado) e são citadas no relatório da fase.
