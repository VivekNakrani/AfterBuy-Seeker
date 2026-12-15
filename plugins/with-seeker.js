const { withAndroidManifest, withAppBuildGradle, withDangerousMod } = require('expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')

module.exports = function withSeeker(config) {
  config = withAndroidManifest(config, (mod) => {
    mod.modResults.manifest.application[0].$['android:networkSecurityConfig'] = '@xml/afterbuy_network'
    return mod
  })
  config = withAppBuildGradle(config, (mod) => {
    const source = mod.modResults.contents
    if (!source.includes('afterbuyDemo')) {
      const match = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{)/
      if (!match.test(source)) throw Error('Android release build type missing')
      mod.modResults.contents = source.replace(
        match,
        '$1\n            if (project.hasProperty("afterbuyDemo")) applicationIdSuffix ".demo"',
      )
    }
    return mod
  })
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml')
      fs.mkdirSync(dir, { recursive: true })
      fs.copyFileSync(path.join(__dirname, 'afterbuy_network.xml'), path.join(dir, 'afterbuy_network.xml'))
      return mod
    },
  ])
}
