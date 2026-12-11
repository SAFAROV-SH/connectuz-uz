import { instagram, youtube } from "./data.js";
import About from "./components/About.jsx";
import Clients from "./components/Clients.jsx";
import Contact from "./components/Contact.jsx";
import Design from "./components/Design.jsx";
import Footer from "./components/Footer.jsx";
import Gear from "./components/Gear.jsx";
import Hero from "./components/Hero.jsx";
import { LightboxProvider } from "./components/Lightbox.jsx";
import Nav from "./components/Nav.jsx";
import { SectionHead } from "./components/ui.jsx";
import { WorkGroups } from "./components/Works.jsx";

export default function App() {
  return (
    <LightboxProvider>
      <a className="skip" href="#main">Asosiy qismga oʻtish</a>
      <Nav />
      <main id="main">
        <Hero />
        <About />
        <Clients />

        <section className="section section--tt section--tb" id="youtube" aria-labelledby="yt-h">
          <div className="wrap">
            <SectionHead small num="03" label="YouTube" id="yt-h" title="YouTube uchun">
              Uzun formatdagi videolar: ritm, dinamika va tomoshabinni oxirigacha ushlab turadigan montaj.
            </SectionHead>
            <WorkGroups groups={youtube} kind="h" />
          </div>
        </section>

        <section className="section section--tt" id="instagram" aria-labelledby="ig-h">
          <div className="wrap">
            <SectionHead small num="04" label="Instagram" id="ig-h" title="Instagram uchun">
              Birinchi soniyadan diqqatni tortadigan qisqa vertikal videolar.
            </SectionHead>
            <WorkGroups groups={instagram} kind="v" cols={4} slots />
          </div>
        </section>

        <Design />

        <Gear />

        <Contact />
      </main>

      <Footer />
    </LightboxProvider>
  );
}
