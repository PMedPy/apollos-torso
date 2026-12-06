# Körpergewichts-Faktoren f

Der Faktor f gibt an, welcher Anteil des Körpergewichts bei einer Körpergewichtsübung tatsächlich bewegt wird. Er geht in die effektive Last ein (Formel A.3 in [FORMELN.md](FORMELN.md)):

$$L_{\text{eff}} = f \cdot m_{\text{KG}} + m_{\text{Zusatz}}$$

Die Werte stehen in `src/data/catalog.ts`. Jede Übung lässt sich unter *Einstellungen → Übungen verwalten* individuell anpassen. Weil nur Rohdaten gespeichert werden, rechnet eine Änderung von f alle Bestwerte rückwirkend neu.

## Herkunft

| Kürzel | Herkunft |
|---|---|
| **m** | gemessen mit Kraftmessplatte |
| **s** | aus Körpersegment-Anteilen abgeleitet |
| **e** | Schätzung ohne direkte Quelle, mit Vorsicht zu genießen |

## Gemessene Werte (m)

| Übung | f | Quelle |
|---|---|---|
| Liegestütze | 0,64 | Wurm, Ebben et al.: *Kinetic analysis of several variations of push-ups*, ISBS Proceedings. Peak-Bodenreaktionskraft 0,64 ± 0,04 × Körpermasse. [Link](https://ojs.ub.uni-konstanz.de/cpa/article/view/4457) |
| Knie-Liegestütze | 0,49 | ebenda, 0,49 ± 0,05 × Körpermasse |

## Aus Segment-Anteilen abgeleitet (s)

Grundlage sind die Massenanteile der Körpersegmente nach Winter (*Biomechanics and Motor Control of Human Movement*, Wiley), zusammengefasst z.B. bei [BioNumbers](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=109721): Hand 0,006 · Unterarm 0,016 · Oberarm 0,028 · Fuß 0,0145 · Unterschenkel 0,0465 · Oberschenkel 0,100 · Kopf-Arme-Rumpf (HAT) 0,678.

Lesehilfe: Bewegt wird alles, was sich bei der Übung mitbewegt. Teile, die ruhen (z.B. Unterschenkel bei der Kniebeuge), werden abgezogen.

| Übung | f | Herleitung |
|---|---|---|
| Klimmzüge, Chin-ups, Dips, Ringdips | 0,96 | ganzer Körper ohne Hände und Unterarme: 1 − 2 · (0,006 + 0,016) |
| Hängen an der Stange | 1,0 | ganzer Körper hängt (isometrisch) |
| Kniebeugen ohne Gewicht, Ausfallschritte, Bulgarian Split Squats, Wandsitzen | 0,88 | ganzer Körper ohne Unterschenkel und Füße: 1 − 2 · (0,0465 + 0,0145) |
| Wadenheben | 0,97 | ganzer Körper ohne Füße: 1 − 2 · 0,0145 |
| Beinheben hängend | 0,32 | beide Beine: 2 · (0,100 + 0,0465 + 0,0145) |
| Hyperextensions | 0,68 | Kopf, Arme und Rumpf (HAT) |

Einschränkung: Segment-Anteile beschreiben, welche Masse bewegt wird, nicht die Hebelverhältnisse. Bei Ausfallschritten trägt z.B. das vordere Bein mehr als die Hälfte. Für den Vergleich derselben Übung über die Zeit, also für Bestwerte und Progression, spielt das keine Rolle, weil f dort konstant ist.

## Schätzungen (e)

Pike-Liegestütze 0,70 · Australian Pull-ups 0,60 · Unterarmstütz und Seitstütz 0,65 · Crunches 0,30 · Ab Wheel 0,60 · Russian Twist 0,30 · Bankdips 0,50

Diese Werte sind grobe Annahmen. Bessere Werte mit Quelle sind willkommen.
