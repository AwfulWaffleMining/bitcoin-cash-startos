import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { rpcHostId, zmqHostId } from '../utils'

/* Ports the first release (29.0.0:0) bound and this one does not. */
const OLD_RPC_PORT = 9002
const OLD_ZMQ_PORT = 7002

export const current = VersionInfo.of({
  version: '29.2.0:0',
  releaseNotes: {
    en_US:
      'Bitcoin Cash Node 29.2.0. Security: the RPC no longer uses a fixed password and is closed unless you turn on Share RPC in Settings; create RPC users with Generate RPC User. Settings now take effect. The node wallet is off by default (an existing wallet is kept and backed up). New Rebuild Chain Data action for resyncing. RPC moved from port 9002 to 8332 and ZeroMQ from 7002 to 28332, no longer on the LAN.',
    es_ES:
      'Bitcoin Cash Node 29.2.0. Seguridad: el RPC ya no usa una contraseña fija y está cerrado salvo que active Compartir RPC en Ajustes; cree usuarios RPC con Generar usuario RPC. Los ajustes ahora surten efecto. El monedero del nodo está desactivado por defecto (un monedero existente se conserva y se respalda). Nueva acción Reconstruir datos de la cadena para resincronizar. El RPC pasa del puerto 9002 al 8332 y ZeroMQ del 7002 al 28332, ya no en la LAN.',
    de_DE:
      'Bitcoin Cash Node 29.2.0. Sicherheit: Das RPC verwendet kein festes Passwort mehr und ist geschlossen, solange RPC teilen in den Einstellungen aus ist; legen Sie RPC-Benutzer mit RPC-Benutzer erzeugen an. Einstellungen wirken jetzt. Die Knoten-Wallet ist standardmäßig aus (eine vorhandene Wallet bleibt erhalten und wird gesichert). Neue Aktion Kettendaten neu aufbauen zum Neusynchronisieren. RPC wechselt von Port 9002 auf 8332 und ZeroMQ von 7002 auf 28332, nicht mehr im LAN.',
    pl_PL:
      'Bitcoin Cash Node 29.2.0. Bezpieczeństwo: RPC nie używa już stałego hasła i jest zamknięte, dopóki nie włączysz Udostępnij RPC w Ustawieniach; użytkowników RPC tworzy akcja Wygeneruj użytkownika RPC. Ustawienia teraz działają. Portfel węzła jest domyślnie wyłączony (istniejący portfel zostaje zachowany i objęty kopią zapasową). Nowa akcja Odbuduj dane łańcucha do ponownej synchronizacji. RPC przeniesiono z portu 9002 na 8332, a ZeroMQ z 7002 na 28332, już nie w sieci LAN.',
    fr_FR:
      'Bitcoin Cash Node 29.2.0. Sécurité : le RPC n’utilise plus de mot de passe fixe et reste fermé tant que Partager le RPC est désactivé dans les Paramètres ; créez des utilisateurs RPC avec Générer un utilisateur RPC. Les paramètres prennent désormais effet. Le portefeuille du nœud est désactivé par défaut (un portefeuille existant est conservé et sauvegardé). Nouvelle action Reconstruire les données de la chaîne pour resynchroniser. Le RPC passe du port 9002 au 8332 et ZeroMQ du 7002 au 28332, plus sur le LAN.',
  },
  migrations: {
    /* From 29.0.0:0, the first release. Nothing to convert on disk: it kept
     * no store.json (seedFiles writes one with defaults) and its datadir is
     * the same path, so the chain and any wallet.dat are used in place. Its
     * bitcoin.conf, which contained the fixed password, is overwritten by the
     * entrypoint on the first start.
     *
     * What does need undoing is state outside the volume: the two bindings
     * whose ports changed (retired here, in the same release that stops
     * binding them, per interfaces.md) and the old "Begin Blockchain Sync"
     * critical task, whose action no longer exists. */
    up: async ({ effects }) => {
      await sdk.MultiHost.of(effects, rpcHostId).retirePort(OLD_RPC_PORT)
      await sdk.MultiHost.of(effects, zmqHostId).retirePort(OLD_ZMQ_PORT)
      await sdk.action.clearTask(effects, 'sync-confirm')
    },
    down: IMPOSSIBLE,
  },
})
