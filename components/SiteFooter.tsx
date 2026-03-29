const BOOK_NOW_HREF =
  "https://app.stridethera.com/patient-scheduling/a5b779f5-abe1-4bca-b395-ebb4981ea8c7";

function SocialSvg({ name }: { name: "facebook" | "x" | "instagram" | "youtube" | "yelp" }) {
  const cls = "h-4 w-4 shrink-0 fill-current";
  switch (name) {
    case "facebook":
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden>
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
    case "x":
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "instagram":
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden>
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case "youtube":
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden>
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case "yelp":
      return (
        <svg className={cls} viewBox="0 0 24 24" aria-hidden>
          <path d="M12 2l2.95 7.25L22 9.27l-5.5 4.03 2.1 7.7L12 17.77 5.4 21l2.1-7.7L2 9.27l7.05-.02L12 2z" />
        </svg>
      );
    default:
      return null;
  }
}

export default function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="container">
          <div className="row">
            <div className="col-sm-3">
              <div id="nav_menu-3" className="widget-container widget_nav_menu">
                <h2 className="widget-title hidden">
                  <span>Footer Left Menu</span>
                </h2>
                <div className="menu-footer-menu-container">
                  <ul id="menu-footer-menu" className="menu">
                    <li
                      id="menu-item-29"
                      className="menu-item menu-item-type-post_type menu-item-object-page menu-item-home current-menu-item page_item page-item-8 current_page_item menu-item-29"
                    >
                      <a href="https://rauschpt.net/" aria-current="page">
                        Home
                      </a>
                    </li>
                    <li id="menu-item-30" className="menu-item menu-item-type-post_type menu-item-object-page menu-item-30">
                      <a href="https://rauschpt.net/blog/">Blog</a>
                    </li>
                    <li id="menu-item-31" className="menu-item menu-item-type-post_type menu-item-object-page menu-item-31">
                      <a href="https://rauschpt.net/about-us/">About Us</a>
                    </li>
                    <li
                      id="menu-item-13813"
                      className="menu-item menu-item-type-post_type menu-item-object-page menu-item-13813"
                    >
                      <a href="https://rauschpt.net/chiropractic-services-laguna-hills/">Chiropractic Services</a>
                    </li>
                    <li id="menu-item-32" className="menu-item menu-item-type-post_type menu-item-object-page menu-item-32">
                      <a href="https://rauschpt.net/physical-therapy/">Physical Therapy</a>
                    </li>
                    <li
                      id="menu-item-11101"
                      className="menu-item menu-item-type-custom menu-item-object-custom menu-item-11101"
                    >
                      <a href="https://rxmassage.net/" target="_blank" rel="noopener noreferrer">
                        Rx Massage
                      </a>
                    </li>
                    <li
                      id="menu-item-12865"
                      className="menu-item menu-item-type-custom menu-item-object-custom menu-item-12865"
                    >
                      <a href="https://rauschpt.net/wellness-membership-cancellation">Rx Wellness Membership</a>
                    </li>
                    <li
                      id="menu-item-11104"
                      className="menu-item menu-item-type-custom menu-item-object-custom menu-item-11104"
                    >
                      <a href="http://stretchfix.net/" target="_blank" rel="noopener noreferrer">
                        StretchFix
                      </a>
                    </li>
                    <li id="menu-item-38" className="menu-item menu-item-type-post_type menu-item-object-page menu-item-38">
                      <a href="https://rauschpt.net/contact-us/">Contact</a>
                    </li>
                    <li id="menu-item-9574" className="menu-item menu-item-type-post_type menu-item-object-page menu-item-9574">
                      <a href="https://rauschpt.net/careers-at-rauschpt/">Careers at Rausch PT</a>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="col-sm-6">
              <div id="text-2" className="widget-container widget_text">
                <h2 className="widget-title hidden">
                  <span>Working Hours</span>
                </h2>
                <div className="textwidget">
                  <table>
                    <tbody>
                      <tr>
                        <th colSpan={2}>We&apos;re Open</th>
                      </tr>
                      <tr>
                        <td className="tabcol" colSpan={2}>
                          <h5>Laguna Niguel</h5>
                        </td>
                      </tr>
                      <tr>
                        <td>Monday – Friday</td>
                        <td>7:00 AM – 7:00 PM</td>
                      </tr>
                      <tr>
                        <td>Saturday</td>
                        <td>7:00 AM – 1:30 PM</td>
                      </tr>
                      <tr>
                        <td className="tabcol" colSpan={2}>
                          <h5>Dana Point</h5>
                        </td>
                      </tr>
                      <tr>
                        <td>Monday – Friday</td>
                        <td>7:00 AM – 7:00 PM</td>
                      </tr>
                      <tr>
                        <td>Saturday </td>
                        <td>7:00 AM – 1:30 PM</td>
                      </tr>
                      <tr>
                        <td className="tabcol" colSpan={2}>
                          <h5>Mission Viejo</h5>
                        </td>
                      </tr>
                      <tr>
                        <td>Monday – Friday</td>
                        <td>7:00 AM – 5:00 PM</td>
                      </tr>
                      <tr>
                        <td className="tabcol" colSpan={2}>
                          <h5>Fort Fitness</h5>
                        </td>
                      </tr>
                      <tr>
                        <td>Monday – Thursday</td>
                        <td>08:00 AM – 5:00 PM</td>
                      </tr>
                      <tr>
                        <td>Friday and Saturday</td>
                        <td>08:00 AM – 1:00 PM</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="col-sm-3 contact">
              <div id="text-3" className="widget-container widget_text">
                <div className="textwidget">
                  <div className="footer_contact_info">
                    <h6 style={{ textAlign: "right" }}>Contact Us</h6>
                    <p className="book-now-link" style={{ textAlign: "right", marginBottom: "20px" }}>
                      <a href={BOOK_NOW_HREF} target="_blank" rel="noopener noreferrer">
                        <span className="text">Book Now</span>
                      </a>
                    </p>
                    <p style={{ textAlign: "right", marginBottom: "20px" }}>
                      <a href="https://g.page/RauschPT?share" target="_blank" rel="noopener noreferrer">
                        30100 Town Center Drive, Y/Z
                        <br />
                        Laguna Niguel, CA 92677
                      </a>
                    </p>
                    <p style={{ textAlign: "right", marginBottom: "20px" }}>
                      <a href="https://maps.app.goo.gl/8RE5YZe1aaxRyKwE6" target="_blank" rel="noopener noreferrer">
                        24582 Del Prado Ave, C
                        <br />
                        Dana Point, CA 92629
                      </a>
                    </p>
                    <p
                      style={{
                        textAlign: "right",
                        lineHeight: "22px",
                        fontSize: "16px",
                        marginBottom: "20px",
                      }}
                    >
                      <a
                        className="c-link"
                        href="https://maps.app.goo.gl/zkLSgr9KdbgSuFUHA"
                        target="_blank"
                        rel="noopener noreferrer"
                        data-stringify-link="https://maps.app.goo.gl/zkLSgr9KdbgSuFUHA"
                        data-sk="tooltip_parent"
                      >
                        24000 Alicia Pkwy Suite 27,
                        <br />
                        Mission Viejo, CA 92691
                      </a>
                    </p>
                    <p
                      style={{
                        textAlign: "right",
                        lineHeight: "22px",
                        fontSize: "16px",
                        marginBottom: "20px",
                      }}
                    >
                      <a href="https://maps.app.goo.gl/mSnW87vLNgmgnEuc6" target="_blank" rel="noopener noreferrer">
                        25252 McIntyre St Suite A,
                        <br />
                        Laguna Hills, CA 92653
                      </a>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="copyright">
        <div className="container">
          <div className="row copyright-row">
            <div className="col-lg-6 copyright-content">
              <span className="copy-right-text">
                Copyright {year}. <a href="https://rauschpt.net/">www.RauschPT.net</a>
                <span className="copyright-inquiry-note"> This inquiry form submits securely to our team.</span>
              </span>
            </div>
            <div className="col-lg-6 footer-social-area">
              <ul className="social-icons">
                <li className="text">Stay Connected</li>
                <li>
                  <a
                    href="https://www.facebook.com/pages/Rausch-Physical-Therapy-Sports-Performance/208958309126626"
                    className="fab fa-facebook-f social-icon-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                  >
                    <SocialSvg name="facebook" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://x.com/rauschpt"
                    className="fa-brands fa-x-twitter social-icon-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Twitter"
                  >
                    <SocialSvg name="x" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.instagram.com/rauschpt/"
                    className="fab fa-instagram social-icon-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                  >
                    <SocialSvg name="instagram" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.youtube.com/channel/UCBsZc_QFIwp2Ool54wwBIUw/"
                    className="fab fa-youtube social-icon-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Youtube"
                  >
                    <SocialSvg name="youtube" />
                  </a>
                </li>
                <li>
                  <a
                    href="http://www.yelp.com/biz/rausch-physical-therapy-and-sports-performance-laguna-niguel"
                    className="fab fa-yelp social-icon-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Yelp"
                  >
                    <SocialSvg name="yelp" />
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
