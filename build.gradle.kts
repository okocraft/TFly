plugins {
    alias(libs.plugins.paperPlugin)
}

repositories {
    mavenCentral()
    maven("https://repo.helpch.at/releases/")
}

paperPlugin {
    paper(libs.platform.paper)
    jarName = "TFly-${project.version}"
}

dependencies {
    compileOnly(libs.placeholderapi)
    implementation(libs.mcmsgdef) {
        exclude(group = "org.jetbrains", module = "annotations")
        exclude(group = "net.kyori", module = "adventure-api")
        exclude(group = "net.kyori", module = "adventure-text-minimessage")
    }
}

tasks.jar {
    // The plugin jar (the shadow jar) inherits this manifest.
    manifest {
        attributes("Automatic-Module-Name" to "net.okocraft.tfly")
    }
}

tasks.shadowJar {
    relocate("dev.siroshun.mcmsgdef", "net.okocraft.tfly.lib.mcmsgdef")
    minimize()
}
