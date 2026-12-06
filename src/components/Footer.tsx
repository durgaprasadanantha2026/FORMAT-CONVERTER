export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <span className="footer-brand">
          <img src="/icons/icon.svg" width={22} height={22} alt="" />
          OmniConvert
          <span className="footer-version mono">v1.0.0</span>
        </span>
        <p className="footer-note">
          Every conversion runs on this device. Files are read with browser APIs, converted in a Web
          Worker and handed straight back to you.
        </p>
      </div>
    </footer>
  )
}
